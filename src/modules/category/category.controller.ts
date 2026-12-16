import type { Request, Response } from "express";
import { createCategorySchema, updateCategorySchema } from "./category.model.js";
import * as categoryService from "./category.service.js";

export async function listCategories(_req: Request, res: Response): Promise<void> {
  const data = await categoryService.listCategories();
  res.status(200).json({ success: true, data });
}

export async function getCategoryById(req: Request, res: Response): Promise<void> {
  const data = await categoryService.getCategoryById(String(req.params.id));
  res.status(200).json({ success: true, data });
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  const input = createCategorySchema.parse(req.body);
  const data = await categoryService.createCategory(input);
  res.status(201).json({ success: true, data });
}

export async function updateCategory(req: Request, res: Response): Promise<void> {
  const input = updateCategorySchema.parse(req.body);
  const data = await categoryService.updateCategory(String(req.params.id), input);
  res.status(200).json({ success: true, data });
}

export async function deleteCategory(req: Request, res: Response): Promise<void> {
  const data = await categoryService.deleteCategory(String(req.params.id));
  res.status(200).json({ success: true, data });
}
