import type { ObjectId } from "mongodb";
import { z } from "zod";

export const TRANSACTION_STATUSES = ["Pending", "Paid", "Failed", "Refunded"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export interface TransactionDocument {
  _id: ObjectId;
  bookingId: ObjectId;
  customerId: string;
  managerId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  stripeSessionId: string;
  transactionId: string;
  status: TransactionStatus;
  createdAt: Date;
}

export interface TransactionResponse {
  _id: string;
  bookingId: string;
  packageName?: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  managerId: string;
  managerName?: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  stripeSessionId: string;
  transactionId: string;
  status: TransactionStatus;
  createdAt: Date;
}

export const listTransactionsQuerySchema = z.object({
  status: z.string().trim().optional(),
});

export const createCheckoutSessionSchema = z.object({
  bookingId: z.string().trim().min(1, "Booking is required"),
});

export const verifyPaymentSchema = z.object({
  bookingId: z.string().trim().min(1, "Booking is required"),
  sessionId: z.string().trim().min(1, "Checkout session is required"),
});

export interface CheckoutSessionResponse {
  url: string;
  sessionId: string;
}

export interface VerifyPaymentResponse {
  bookingId: string;
  paymentStatus: "Paid";
  transactionId: string;
}

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type CreateCheckoutSessionInput = z.infer<typeof createCheckoutSessionSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
