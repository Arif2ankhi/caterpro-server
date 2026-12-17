import type { Request, Response } from "express";
import { AppError } from "../../infrastructure/error.middleware.js";
import { createPackageSchema, listPackagesQuerySchema } from "./package.model.js";
import * as packageService from "./package.service.js";

export async function getPackages(req: Request, res: Response): Promise<void> {
  const query = listPackagesQuerySchema.parse(req.query);
  const { data, meta } = await packageService.getPackages(query);
  res.status(200).json({ success: true, data, meta });
}

export async function getPackageById(req: Request, res: Response): Promise<void> {
  const data = await packageService.getPackageById(String(req.params.id));
  if (!data) {
    throw new AppError(404, "Package not found");
  }
  res.status(200).json({ success: true, data });
}

export async function createPackage(req: Request, res: Response): Promise<void> {
  const input = createPackageSchema.parse(req.body);
  const data = await packageService.createPackage(input);
  res.status(201).json({ success: true, data });
}
