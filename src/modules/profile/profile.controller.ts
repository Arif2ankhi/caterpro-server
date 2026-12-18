import type { Request, Response } from "express";
import { updateProfileSchema } from "./profile.model.js";
import * as profileService from "./profile.service.js";

export async function getProfile(req: Request, res: Response): Promise<void> {
  const data = await profileService.getProfile(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function updateProfile(req: Request, res: Response): Promise<void> {
  const input = updateProfileSchema.parse(req.body);
  const data = await profileService.updateProfile(req.user!.id, input);
  res.status(200).json({ success: true, data });
}
