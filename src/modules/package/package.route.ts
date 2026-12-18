import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as packageController from "./package.controller.js";

const router = Router();

router.get("/", packageController.getPackages);
router.post(
  "/",
  verifyAuth,
  authorizeRoles("manager", "admin"),
  packageController.createPackage
);
router.get(
  "/manager",
  verifyAuth,
  authorizeRoles("manager"),
  packageController.getMyPackages
);
router.get(
  "/manage/mine",
  verifyAuth,
  authorizeRoles("manager"),
  packageController.getMyPackages
);
router.post(
  "/manage",
  verifyAuth,
  authorizeRoles("manager"),
  packageController.createManagedPackage
);
router.patch(
  "/:id",
  verifyAuth,
  authorizeRoles("manager", "admin"),
  packageController.updatePackage
);
router.delete(
  "/:id",
  verifyAuth,
  authorizeRoles("manager", "admin"),
  packageController.deletePackage
);
router.get("/:id", packageController.getPackageById);

export default router;
