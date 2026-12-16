import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as packageController from "./package.controller.js";

const router = Router();

router.get("/", packageController.listPackages);
router.get(
  "/mine",
  verifyAuth,
  authorizeRoles("manager"),
  packageController.listMyPackages
);
router.post(
  "/",
  verifyAuth,
  authorizeRoles("manager"),
  packageController.createPackage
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
