import { Router } from "express";
import * as packageController from "./package.controller.js";

const router = Router();

router.get("/", packageController.getPackages);
router.post("/", packageController.createPackage);
router.get("/:id", packageController.getPackageById);

export default router;
