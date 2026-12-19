import { Router } from "express";
import * as aiController from "./ai.controller.js";

const router = Router();

router.post("/chat", aiController.chat);

export default router;
