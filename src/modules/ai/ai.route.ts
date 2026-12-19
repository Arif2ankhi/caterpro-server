import { Router, type NextFunction, type Request, type Response } from "express";
import * as aiController from "./ai.controller.js";

const router = Router();

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const requestCounts = new Map<string, { count: number; resetAt: number }>();

function rateLimitAiChat(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const now = Date.now();

  if (requestCounts.size > 1000) {
    for (const [key, entry] of requestCounts) {
      if (entry.resetAt <= now) requestCounts.delete(key);
    }
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const current = requestCounts.get(ip);

  if (!current || current.resetAt <= now) {
    requestCounts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }

  current.count += 1;
  if (current.count > RATE_LIMIT_MAX_REQUESTS) {
    res.setHeader(
      "Retry-After",
      String(Math.max(1, Math.ceil((current.resetAt - now) / 1000)))
    );
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again in a minute.",
    });
    return;
  }

  next();
}

router.post("/chat", rateLimitAiChat, aiController.chat);

export default router;
