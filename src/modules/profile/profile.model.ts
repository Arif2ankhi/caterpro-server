import type { ObjectId } from "mongodb";
import { z } from "zod";

export interface BusinessInfo {
  businessName?: string;
  description?: string;
  address?: string;
  logo?: string;
}

export interface UserDocument {
  _id: ObjectId;
  name?: string;
  email?: string;
  image?: string | null;
  role?: string;
  status?: string;
  phone?: string;
  businessInfo?: BusinessInfo;
  createdAt?: Date;
}

export interface UserProfileResponse {
  _id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  status: string;
  phone?: string;
  businessInfo?: BusinessInfo;
  createdAt?: Date;
}

const optionalUrl = z
  .string()
  .trim()
  .url("Please enter a valid image URL")
  .or(z.literal(""));

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").optional(),
    image: optionalUrl.optional(),
    phone: z.string().trim().optional(),
    businessInfo: z
      .object({
        businessName: z.string().trim().optional(),
        description: z.string().trim().optional(),
        address: z.string().trim().optional(),
        logo: optionalUrl.optional(),
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
