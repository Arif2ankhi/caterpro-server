import type { ObjectId } from "mongodb";
import { z } from "zod";
import type { BookingResponse } from "../booking/booking.model.js";

export const TRANSACTION_STATUSES = [
  "Pending",
  "Succeeded",
  "Failed",
  "Refunded",
] as const;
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
  paidAt?: Date;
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
  paidAt?: Date;
  createdAt: Date;
}

export interface ManagerPaymentsResponse {
  transactions: TransactionResponse[];
  totalRevenueReceived: number;
  successfulTransactions: number;
  pendingPayments: number;
  pendingPaymentsAmount: number;
  completedAwaitingPayment: number;
  completedAwaitingPaymentAmount: number;
  awaitingPaymentBookings: BookingResponse[];
}

export interface AdminPaymentsResponse {
  transactions: TransactionResponse[];
  completedUnpaidBookings: BookingResponse[];
  awaitingPaymentBookings: BookingResponse[];
  totalRevenueReceived: number;
  successfulTransactions: number;
  pendingPayments: number;
  pendingPaymentsAmount: number;
  completedAwaitingPayment: number;
  completedAwaitingPaymentAmount: number;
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
  customerName?: string;
  customerEmail?: string;
  transactionId: string;
  packageName?: string;
  eventDate?: Date;
  guestCount?: number;
  amount?: number;
  paidAt?: Date;
}

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type CreateCheckoutSessionInput = z.infer<typeof createCheckoutSessionSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
