import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as dashboardController from "./dashboard.controller.js";

const router = Router();

router.get(
  "/manager",
  verifyAuth,
  authorizeRoles("manager"),
  dashboardController.getManagerDashboard
);
router.get(
  "/admin",
  verifyAuth,
  authorizeRoles("admin"),
  dashboardController.getAdminDashboard
);

export default router;
