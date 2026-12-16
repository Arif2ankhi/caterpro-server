import type { Request, Response } from "express";
import { AppError } from "../../infrastructure/error.middleware.js";
import {
  createPackageSchema,
  listPackagesQuerySchema,
  updatePackageSchema,
} from "./package.model.js";
import * as packageService from "./package.service.js";

export async function listPackages(req: Request, res: Response): Promise<void> {
  const query = listPackagesQuerySchema.parse(req.query);
  const { data, meta } = await packageService.listPackages(query);
  res.status(200).json({ success: true, data, meta });
}

export async function getPackageById(req: Request, res: Response): Promise<void> {
  const data = await packageService.getPackageById(String(req.params.id));
  res.status(200).json({ success: true, data });
}

export async function listMyPackages(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  const data = await packageService.listMyPackages(req.user.id);
  res.status(200).json({ success: true, data });
}

export async function createPackage(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  const input = createPackageSchema.parse(req.body);
  const data = await packageService.createPackage(req.user.id, input);
  res.status(201).json({ success: true, data });
}

export async function updatePackage(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  const input = updatePackageSchema.parse(req.body);
  const data = await packageService.updatePackage(String(req.params.id), input, req.user);
  res.status(200).json({ success: true, data });
}

export async function deletePackage(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  const data = await packageService.deletePackage(String(req.params.id), req.user);
  res.status(200).json({ success: true, data });
}
