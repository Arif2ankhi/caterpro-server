import type { ObjectId } from "mongodb";
import { z } from "zod";

export interface CategoryDocument {
  _id: ObjectId;
  name: string;
  description: string;
  image: string;
  createdAt: Date;
}

export interface CategoryResponse {
  _id: string;
  name: string;
  description: string;
  image: string;
  createdAt: Date;
}

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
  description: z.string().trim().min(1, "Category description is required"),
  image: z.string().trim().min(1, "Category image is required"),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, "Category name cannot be empty").optional(),
    description: z
      .string()
      .trim()
      .min(1, "Category description cannot be empty")
      .optional(),
    image: z.string().trim().min(1, "Category image cannot be empty").optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
