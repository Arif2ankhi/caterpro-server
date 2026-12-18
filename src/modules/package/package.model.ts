import type { ObjectId } from "mongodb";
import { z } from "zod";

export const PACKAGE_CATEGORIES = [
  "Wedding",
  "Corporate",
  "Birthday",
  "Outdoor",
  "Family Gathering",
] as const;

export type PackageCategory = (typeof PACKAGE_CATEGORIES)[number];

export interface MenuItemDocument {
  name: string;
  description?: string;
  category?: string;
  image?: string;
}

export interface ManagerInfo {
  name?: string;
  businessName?: string;
  email?: string;
  phone?: string;
  description?: string;
  address?: string;
}

export interface PackageDocument {
  _id: ObjectId;
  image: string;
  name: string;
  description: string;
  category: string;
  pricePerPerson: number;
  minGuests: number;
  isMostRequested: boolean;
  isAvailable: boolean;
  isDeleted: boolean;
  menuItems: MenuItemDocument[];
  additionalInfo?: string;
  managerId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PackageResponse {
  _id: string;
  managerId?: string;
  image: string;
  name: string;
  description: string;
  category: string;
  pricePerPerson: number;
  minGuests: number;
  isMostRequested: boolean;
  isAvailable: boolean;
  isDeleted: boolean;
  menuItems: MenuItemDocument[];
  additionalInfo?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PackageDetailResponse extends PackageResponse {
  managerInfo: ManagerInfo | null;
}

const menuItemSchema = z.object({
  name: z.string().trim().min(1, "Menu item name is required"),
  description: z.string().trim().optional(),
  category: z.string().trim().optional(),
  image: z
    .string()
    .trim()
    .url("Menu item image must be a valid URL")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const createPackageSchema = z.object({
  image: z
    .string()
    .trim()
    .min(1, "Package image URL is required")
    .url("Package image must be a valid URL"),
  name: z.string().trim().min(1, "Package name is required"),
  description: z.string().trim().min(1, "Short description is required"),
  category: z
    .string()
    .trim()
    .min(1, "Please choose a valid catering category")
    .max(80, "Category name is too long"),
  pricePerPerson: z.coerce
    .number()
    .positive("Price per person must be greater than 0"),
  minGuests: z.coerce
    .number()
    .int("Minimum guests must be a whole number")
    .positive("Minimum guests must be greater than 0"),
  isMostRequested: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  menuItems: z.array(menuItemSchema).default([]),
  additionalInfo: z.string().trim().optional(),
  managerId: z.string().trim().optional(),
});

export const listPackagesQuerySchema = z
  .object({
    search: z.string().trim().optional(),
    category: z.string().trim().optional(),
    minPrice: z.coerce.number().min(0, "minPrice cannot be negative").optional(),
    maxPrice: z.coerce.number().min(0, "maxPrice cannot be negative").optional(),
    sort: z.enum(["price_asc", "price_desc", "newest"]).default("newest"),
    featured: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(6),
  })
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    { message: "minPrice must be less than or equal to maxPrice", path: ["minPrice"] }
  );

export const updatePackageSchema = createPackageSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
export type ListPackagesQuery = z.infer<typeof listPackagesQuerySchema>;
