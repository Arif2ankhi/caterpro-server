import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as categoryController from "./category.controller.js";

const router = Router();

router.get("/", categoryController.listCategories);
router.get("/:id", categoryController.getCategoryById);

router.post(
  "/",
  verifyAuth,
  authorizeRoles("admin"),
  categoryController.createCategory
);
router.patch(
  "/:id",
  verifyAuth,
  authorizeRoles("admin"),
  categoryController.updateCategory
);
router.delete(
  "/:id",
  verifyAuth,
  authorizeRoles("admin"),
  categoryController.deleteCategory
);

export default router;
