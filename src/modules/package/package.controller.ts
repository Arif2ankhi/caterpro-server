import type { Request, Response } from "express";
import { AppError } from "../../infrastructure/error.middleware.js";
import {
  createPackageSchema,
  listPackagesQuerySchema,
  updatePackageSchema,
} from "./package.model.js";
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
  const data = await packageService.createPackage(input, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(201).json({ success: true, data });
}

export async function getMyPackages(req: Request, res: Response): Promise<void> {
  const data = await packageService.getManagerPackages(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function createManagedPackage(req: Request, res: Response): Promise<void> {
  const input = createPackageSchema.parse(req.body);
  const data = await packageService.createPackage(input, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(201).json({ success: true, data });
}

export async function updatePackage(req: Request, res: Response): Promise<void> {
  const input = updatePackageSchema.parse(req.body);
  const data = await packageService.updatePackage(String(req.params.id), input, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
}

export async function deletePackage(req: Request, res: Response): Promise<void> {
  const data = await packageService.softDeletePackage(String(req.params.id), {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
}
