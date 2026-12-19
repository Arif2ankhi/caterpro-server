import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../../infrastructure/error.middleware.js";
import { chatWithAssistant } from "./ai.service.js";

const chatHistoryTurnSchema = z.object({
  role: z.enum(["user", "model"]),
  text: z.string().trim().min(1).max(4000),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(4000),
  history: z.array(chatHistoryTurnSchema).max(20).optional(),
});

export async function chat(req: Request, res: Response): Promise<void> {
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(
      400,
      parsed.error.issues[0]?.message || "Invalid chat request"
    );
  }
  const reply = await chatWithAssistant(parsed.data);
  res.status(200).json({ success: true, data: { reply } });
}
