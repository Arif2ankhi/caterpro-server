import { Router } from "express";
import { verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as profileController from "./profile.controller.js";

const router = Router();

router.use(verifyAuth);
router.get("/", profileController.getProfile);
router.patch("/", profileController.updateProfile);

export default router;
