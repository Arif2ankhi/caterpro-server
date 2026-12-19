import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { ObjectId } from "mongodb";
import { getDB } from "./db.js";
import { AppError } from "./error.middleware.js";

export type UserRole = "CUSTOMER" | "MANAGER" | "ADMIN";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const ROLES: readonly UserRole[] = ["CUSTOMER", "MANAGER", "ADMIN"];

export type RoleInput = UserRole | Lowercase<UserRole>;

function normalizeRole(role: unknown): UserRole {
  const upper = typeof role === "string" ? role.toUpperCase() : "";
  return (ROLES as readonly string[]).includes(upper) ? (upper as UserRole) : "CUSTOMER";
}

function getJwksUrl(): URL {
  const baseUrl = (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim()
    .replace(/\/+$/, "");
  return new URL(`${baseUrl}/api/auth/jwks`);
}

let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let cachedJwksUrl: string | null = null;

function getRemoteJwks(): ReturnType<typeof createRemoteJWKSet> {
  const url = getJwksUrl();
  const href = url.toString();
  if (!cachedJwks || cachedJwksUrl !== href) {
    cachedJwks = createRemoteJWKSet(url);
    cachedJwksUrl = href;
  }
  return cachedJwks;
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();
  return token || undefined;
}

function getStringClaim(
  payload: JWTPayload,
  key: string
): string | undefined {
  const value = (payload as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Verifies the BetterAuth JWT from `Authorization: Bearer <token>` against
 * the BetterAuth JWKS endpoint (`/api/auth/jwks`) and attaches
 * `req.user = { id, email, name, role, status }`.
 */
export async function verifyAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, "Authentication required");
    }

    let payload: JWTPayload;
    try {
      const verified = await jwtVerify(token, getRemoteJwks());
      payload = verified.payload;
    } catch {
      throw new AppError(401, "Invalid or expired token");
    }

    const id = getStringClaim(payload, "sub") ?? getStringClaim(payload, "id");
    if (!id) {
      throw new AppError(401, "Invalid token subject");
    }

    const claimedRole = getStringClaim(payload, "role");
    const claimedEmail = getStringClaim(payload, "email") ?? "";
    const claimedName = getStringClaim(payload, "name") ?? "";

    if (claimedRole) {
      req.user = {
        id,
        email: claimedEmail,
        name: claimedName,
        role: normalizeRole(claimedRole),
        status: "active",
      };
      next();
      return;
    }

    // Role missing from JWT payload: fall back to the user record in MongoDB.
    if (!ObjectId.isValid(id)) {
      throw new AppError(401, "Invalid token subject");
    }

    const user = await getDB()
      .collection("user")
      .findOne({ _id: new ObjectId(id) });

    if (!user) {
      throw new AppError(401, "User not found");
    }

    const status = String(user.status ?? "active").toLowerCase();
    if (status !== "active") {
      throw new AppError(403, "Account is inactive");
    }

    req.user = {
      id: String(user._id),
      email: claimedEmail || String(user.email ?? ""),
      name: claimedName || String(user.name ?? ""),
      role: normalizeRole(user.role),
      status,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Role guard. Must run after `verifyAuth`.
 * Accepts role names case-insensitively ("admin", "ADMIN", "Manager", ...).
 */
export function authorizeRoles(...roles: RoleInput[]) {
  const allowed = new Set(roles.map((role) => role.toUpperCase()));

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (!allowed.has(req.user.role)) {
      next(new AppError(403, "You do not have permission to perform this action"));
      return;
    }
    next();
  };
}
