import { ObjectId } from "mongodb";
import { z } from "zod";

export interface BusinessInfo {
  businessName?: string;
  description?: string;
  address?: string;
  logo?: string;
}

export interface MenuItemDocument {
  _id: ObjectId;
  name: string;
  image?: string;
  description: string;
  category: string;
  isAvailable: boolean;
  isDeleted: boolean;
  createdAt: Date;
}

export interface PackageDocument {
  _id: ObjectId;
  managerId: string;
  categoryId: ObjectId;
  name: string;
  description: string;
  image: string;
  pricePerPerson: number;
  minGuests: number;
  menuItems: MenuItemDocument[];
  additionalInfo?: string;
  isAvailable: boolean;
  isDeleted: boolean;
  createdAt: Date;
}

export interface MenuItemResponse {
  _id: string;
  name: string;
  image?: string;
  description: string;
  category: string;
  isAvailable: boolean;
  isDeleted: boolean;
  createdAt: Date;
}

export interface PackageResponse {
  _id: string;
  managerId: string;
  categoryId: string;
  name: string;
  description: string;
  image: string;
  pricePerPerson: number;
  minGuests: number;
  menuItems: MenuItemResponse[];
  additionalInfo?: string;
  isAvailable: boolean;
  isDeleted: boolean;
  createdAt: Date;
}

export interface PackageDetailResponse extends PackageResponse {
  manager: {
    name: string;
    businessInfo: BusinessInfo | null;
  } | null;
  category: {
    _id: string;
    name: string;
  } | null;
}

const objectIdString = (label: string) =>
  z
    .string()
    .trim()
    .refine((value) => ObjectId.isValid(value), {
      message: `Invalid ${label} id`,
    });

export const menuItemSchema = z.object({
  _id: z.string().trim().optional(),
  name: z.string().trim().min(1, "Menu item name is required"),
  image: z.string().trim().optional(),
  description: z.string().trim().min(1, "Menu item description is required"),
  category: z.string().trim().min(1, "Menu item category is required"),
  isAvailable: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
});

export const createPackageSchema = z.object({
  name: z.string().trim().min(1, "Package name is required"),
  description: z.string().trim().min(1, "Package description is required"),
  categoryId: objectIdString("category"),
  image: z.string().trim().min(1, "Package image is required"),
  pricePerPerson: z.coerce
    .number()
    .positive("Price per person must be greater than 0"),
  minGuests: z.coerce
    .number()
    .int("Minimum guests must be an integer")
    .positive("Minimum guests must be greater than 0"),
  menuItems: z.array(menuItemSchema).default([]),
  additionalInfo: z.string().trim().optional(),
  isAvailable: z.boolean().default(true),
});

export const updatePackageSchema = z
  .object({
    name: z.string().trim().min(1, "Package name cannot be empty").optional(),
    description: z
      .string()
      .trim()
      .min(1, "Package description cannot be empty")
      .optional(),
    categoryId: objectIdString("category").optional(),
    image: z.string().trim().min(1, "Package image cannot be empty").optional(),
    pricePerPerson: z.coerce
      .number()
      .positive("Price per person must be greater than 0")
      .optional(),
    minGuests: z.coerce
      .number()
      .int("Minimum guests must be an integer")
      .positive("Minimum guests must be greater than 0")
      .optional(),
    menuItems: z.array(menuItemSchema).optional(),
    additionalInfo: z.string().trim().optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const listPackagesQuerySchema = z
  .object({
    search: z.string().trim().optional(),
    categoryId: objectIdString("category").optional(),
    minPrice: z.coerce.number().min(0, "minPrice cannot be negative").optional(),
    maxPrice: z.coerce.number().min(0, "maxPrice cannot be negative").optional(),
    sort: z.enum(["price_asc", "price_desc", "newest"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
  })
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    { message: "minPrice must be less than or equal to maxPrice", path: ["minPrice"] }
  );

export type MenuItemInput = z.infer<typeof menuItemSchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
export type ListPackagesQuery = z.infer<typeof listPackagesQuerySchema>;
