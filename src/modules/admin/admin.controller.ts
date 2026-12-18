import type { Request, Response } from "express";
import {
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from "./admin.model.js";
import * as adminService from "./admin.service.js";

export async function getStats(_req: Request, res: Response): Promise<void> {
  const data = await adminService.getStats();
  res.status(200).json({ success: true, data });
}

export async function listUsers(req: Request, res: Response): Promise<void> {
  const query = listUsersQuerySchema.parse(req.query);
  const data = await adminService.listUsers(query);
  res.status(200).json({ success: true, data });
}

export async function updateUserRole(req: Request, res: Response): Promise<void> {
  const input = updateUserRoleSchema.parse(req.body);
  const data = await adminService.updateUserRole(
    String(req.params.id),
    input,
    req.user!.id
  );
  res.status(200).json({ success: true, data });
}

export async function updateUserStatus(req: Request, res: Response): Promise<void> {
  const input = updateUserStatusSchema.parse(req.body);
  const data = await adminService.updateUserStatus(
    String(req.params.id),
    input,
    req.user!.id
  );
  res.status(200).json({ success: true, data });
}

export async function listManagers(_req: Request, res: Response): Promise<void> {
  const data = await adminService.listManagers();
  res.status(200).json({ success: true, data });
}

export async function listPackages(_req: Request, res: Response): Promise<void> {
  const data = await adminService.listAllPackages();
  res.status(200).json({ success: true, data });
}
