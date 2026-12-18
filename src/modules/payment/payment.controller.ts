import type { Request, Response } from "express";
import {
  createCheckoutSessionSchema,
  listTransactionsQuerySchema,
  verifyPaymentSchema,
} from "./payment.model.js";
import * as paymentService from "./payment.service.js";

export async function getCustomerHistory(req: Request, res: Response): Promise<void> {
  const data = await paymentService.getCustomerTransactions(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function getManagerHistory(req: Request, res: Response): Promise<void> {
  const data = await paymentService.getManagerTransactions(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function getManagerPayments(req: Request, res: Response): Promise<void> {
  const data = await paymentService.getManagerPayments(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function getAdminHistory(req: Request, res: Response): Promise<void> {
  const query = listTransactionsQuerySchema.parse(req.query);
  const data = await paymentService.getAllTransactions(query);
  res.status(200).json({ success: true, data });
}

export async function getAdminPayments(req: Request, res: Response): Promise<void> {
  const query = listTransactionsQuerySchema.parse(req.query);
  const data = await paymentService.getAdminPayments(query);
  res.status(200).json({ success: true, data });
}

export async function createCheckoutSession(req: Request, res: Response): Promise<void> {
  const input = createCheckoutSessionSchema.parse(req.body);
  const data = await paymentService.createCheckoutSession(req.user!.id, input);
  res.status(200).json({ success: true, data });
}

export async function verifySession(req: Request, res: Response): Promise<void> {
  const input = verifyPaymentSchema.parse(req.body);
  const data = await paymentService.verifyCheckoutSession(req.user!.id, input);
  res.status(200).json({ success: true, data });
}

export async function verifyPayment(req: Request, res: Response): Promise<void> {
  const input = verifyPaymentSchema.parse(req.body);
  const data = await paymentService.verifyPayment(req.user!.id, input);
  res.status(200).json({ success: true, data });
}
