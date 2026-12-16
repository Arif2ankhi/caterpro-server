import type { NextFunction, Request, Response } from "express";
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

function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return part.slice(separator + 1).trim();
    }
  }
  return undefined;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length).trim() || undefined;
  }

  const raw =
    parseCookie(req.headers.cookie, "better-auth.session_token") ??
    parseCookie(req.headers.cookie, "__Secure-better-auth.session_token");

  if (!raw) return undefined;

  // BetterAuth signs cookies as "<token>.<signature>"; the DB stores the raw token.
  return raw.split(".")[0] || raw;
}

/**
 * Verifies the BetterAuth session directly against the MongoDB `session`
 * and `user` collections (owned by BetterAuth in `web/`).
 * Attaches `req.user = { id, email, name, role, status }`.
 */
export async function verifyAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(401, "Authentication required");
    }

    const db = getDB();
    const session = await db.collection("session").findOne({
      token,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      throw new AppError(401, "Invalid or expired session");
    }

    const userId = session.userId as string | undefined;
    if (!userId || !ObjectId.isValid(userId)) {
      throw new AppError(401, "Invalid session");
    }

    const user = await db
      .collection("user")
      .findOne({ _id: new ObjectId(userId) });

    if (!user) {
      throw new AppError(401, "User not found");
    }

    const status = String(user.status ?? "active").toLowerCase();
    if (status !== "active") {
      throw new AppError(403, "Account is inactive");
    }

    req.user = {
      id: String(user._id),
      email: String(user.email ?? ""),
      name: String(user.name ?? ""),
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
