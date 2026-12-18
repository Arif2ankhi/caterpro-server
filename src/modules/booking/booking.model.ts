import type { ObjectId } from "mongodb";
import { z } from "zod";

export const BOOKING_STATUSES = [
  "Pending",
  "Rejected",
  "Cancelled",
  "Confirmed",
  "Preparation",
  "In Progress",
  "Completed",
] as const;

export const PAYMENT_STATUSES = [
  "Unpaid",
  "Pending",
  "Paid",
  "Failed",
  "Refunded",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface BookingMenuItemSnapshot {
  name: string;
  description?: string;
  category?: string;
  image?: string;
}

export interface BookingPackageSnapshot {
  name: string;
  image?: string;
  pricePerPerson: number;
  minGuests?: number;
  menuItems: BookingMenuItemSnapshot[];
}

export interface BookingDocument {
  _id: ObjectId;
  customerId: string;
  managerId: string;
  packageId: ObjectId;
  packageSnapshot: BookingPackageSnapshot;
  eventType: string;
  eventDate: Date;
  location: string;
  guestCount: number;
  specialInstructions?: string;
  totalAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingResponse {
  _id: string;
  customerId: string;
  managerId: string;
  customerName?: string;
  customerEmail?: string;
  managerName?: string;
  managerBusinessName?: string;
  packageId: string;
  packageSnapshot: BookingPackageSnapshot;
  eventType: string;
  eventDate: Date;
  location: string;
  guestCount: number;
  specialInstructions?: string;
  totalAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const createBookingSchema = z.object({
  packageId: z.string().trim().min(1, "Package is required"),
  eventType: z.string().trim().min(1, "Event type is required"),
  eventDate: z.coerce.date({ message: "A valid event date is required" }),
  location: z.string().trim().min(1, "Event location is required"),
  guestCount: z.coerce
    .number()
    .int("Guest count must be a whole number")
    .positive("Guest count must be greater than 0"),
  specialInstructions: z.string().trim().optional(),
});

export const updateBookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES, { message: "Invalid booking status" }),
});

export const listBookingsQuerySchema = z.object({
  status: z.string().trim().optional(),
  paymentStatus: z.string().trim().optional(),
  managerId: z.string().trim().optional(),
  customerId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  date: z.string().trim().optional(),
});

export const bookingDecisionSchema = z
  .object({
    decision: z.string().trim().optional(),
    action: z.string().trim().optional(),
    status: z.string().trim().optional(),
  })
  .transform((value, ctx) => {
    const raw = (
      value.decision ??
      value.action ??
      value.status ??
      ""
    ).toLowerCase();
    if (["accept", "accepted", "confirm", "confirmed"].includes(raw)) {
      return "accept" as const;
    }
    if (["reject", "rejected", "decline", "declined"].includes(raw)) {
      return "reject" as const;
    }
    ctx.addIssue({
      code: "custom",
      message: "Decision must be accept or reject",
    });
    return z.NEVER;
  });

export const assignManagerSchema = z.object({
  managerId: z.string().trim().min(1, "Manager is required"),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type BookingDecision = z.infer<typeof bookingDecisionSchema>;
