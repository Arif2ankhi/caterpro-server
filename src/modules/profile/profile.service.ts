import { ObjectId, type Collection } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type {
  UpdateProfileInput,
  UserDocument,
  UserProfileResponse,
} from "./profile.model.js";

function users(): Collection<UserDocument> {
  return getDB().collection<UserDocument>("user");
}

export function normalizeRoleValue(role: unknown): string {
  const upper = typeof role === "string" ? role.toUpperCase() : "";
  return upper === "ADMIN" || upper === "MANAGER" || upper === "CUSTOMER"
    ? upper
    : "CUSTOMER";
}

export function serializeUser(doc: UserDocument): UserProfileResponse {
  return {
    _id: doc._id.toString(),
    name: doc.name ?? "",
    email: doc.email ?? "",
    image: doc.image ?? null,
    role: normalizeRoleValue(doc.role),
    status: String(doc.status ?? "active").toLowerCase(),
    ...(doc.phone ? { phone: doc.phone } : {}),
    ...(doc.businessInfo ? { businessInfo: doc.businessInfo } : {}),
    ...(doc.createdAt ? { createdAt: doc.createdAt } : {}),
  };
}

function parseUserId(userId: string): ObjectId {
  if (!ObjectId.isValid(userId)) {
    throw new AppError(400, "Invalid user id");
  }
  return new ObjectId(userId);
}

export async function getProfile(userId: string): Promise<UserProfileResponse> {
  const doc = await users().findOne({ _id: parseUserId(userId) });
  if (!doc) throw new AppError(404, "User not found");
  return serializeUser(doc);
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<UserProfileResponse> {
  const _id = parseUserId(userId);
  const existing = await users().findOne({ _id });
  if (!existing) throw new AppError(404, "User not found");

  const update: Record<string, unknown> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.image !== undefined) update.image = input.image || null;
  if (input.phone !== undefined) update.phone = input.phone;
  if (input.businessInfo !== undefined) update.businessInfo = input.businessInfo;

  await users().updateOne({ _id }, { $set: update });
  const updated = await users().findOne({ _id });
  if (!updated) throw new AppError(404, "User not found");
  return serializeUser(updated);
}
