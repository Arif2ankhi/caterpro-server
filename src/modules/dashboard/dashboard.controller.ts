import type { Request, Response } from "express";
import * as dashboardService from "./dashboard.service.js";

export async function getManagerDashboard(
  req: Request,
  res: Response
): Promise<void> {
  const data = await dashboardService.getManagerStats(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function getAdminDashboard(
  _req: Request,
  res: Response
): Promise<void> {
  const data = await dashboardService.getAdminStats();
  res.status(200).json({ success: true, data });
}
