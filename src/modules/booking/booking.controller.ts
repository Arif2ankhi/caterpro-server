import type { Request, Response } from "express";
import { AppError } from "../../infrastructure/error.middleware.js";
import {
  assignManagerSchema,
  bookingDecisionSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  updateBookingStatusSchema,
} from "./booking.model.js";
import * as bookingService from "./booking.service.js";

const PROTECTED_BOOKING_FIELDS = [
  "paymentStatus",
  "pricePerPerson",
  "totalAmount",
  "total",
  "price",
  "managerId",
];

function assertNoProtectedFields(
  body: unknown,
  message = "This field cannot be modified through this endpoint"
): void {
  if (!body || typeof body !== "object") return;
  for (const field of PROTECTED_BOOKING_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      throw new AppError(400, `${field}: ${message}`);
    }
  }
}

export async function createBooking(req: Request, res: Response): Promise<void> {
  const input = createBookingSchema.parse(req.body);
  const data = await bookingService.createBooking(req.user!.id, input);
  res.status(201).json({ success: true, data });
}

export async function getMyBookings(req: Request, res: Response): Promise<void> {
  const data = await bookingService.getCustomerBookings(req.user!.id);
  res.status(200).json({ success: true, data });
}

export async function getManagerBookings(req: Request, res: Response): Promise<void> {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const data = await bookingService.getManagerBookings(req.user!.id, status);
  res.status(200).json({ success: true, data });
}

export async function getAllBookings(req: Request, res: Response): Promise<void> {
  const query = listBookingsQuerySchema.parse(req.query);
  const data = await bookingService.getAllBookings(query);
  res.status(200).json({ success: true, data });
}

export async function getBookingById(req: Request, res: Response): Promise<void> {
  const data = await bookingService.getBookingById(String(req.params.id), {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
}

export async function cancelBooking(req: Request, res: Response): Promise<void> {
  const data = await bookingService.cancelBooking(
    String(req.params.id),
    req.user!.id
  );
  res.status(200).json({ success: true, data });
}

export async function decideBooking(req: Request, res: Response): Promise<void> {
  assertNoProtectedFields(
    req.body,
    "decisions cannot change prices, totals or payment status"
  );
  const decision = bookingDecisionSchema.parse(req.body);
  const data = await bookingService.decideBooking(
    String(req.params.id),
    req.user!.id,
    decision
  );
  res.status(200).json({ success: true, data });
}

export async function acceptBooking(req: Request, res: Response): Promise<void> {
  const data = await bookingService.acceptBooking(
    String(req.params.id),
    req.user!.id
  );
  res.status(200).json({ success: true, data });
}

export async function rejectBooking(req: Request, res: Response): Promise<void> {
  const data = await bookingService.rejectBooking(
    String(req.params.id),
    req.user!.id
  );
  res.status(200).json({ success: true, data });
}

export async function updateBookingStatus(req: Request, res: Response): Promise<void> {
  assertNoProtectedFields(
    req.body,
    "event status updates cannot change prices, totals or payment status"
  );
  const input = updateBookingStatusSchema.parse(req.body);
  const data = await bookingService.updateBookingStatus(
    String(req.params.id),
    input,
    { id: req.user!.id, role: req.user!.role }
  );
  res.status(200).json({ success: true, data });
}

export async function assignManager(req: Request, res: Response): Promise<void> {
  const input = assignManagerSchema.parse(req.body);
  const data = await bookingService.assignManager(
    String(req.params.id),
    input.managerId
  );
  res.status(200).json({ success: true, data });
}
