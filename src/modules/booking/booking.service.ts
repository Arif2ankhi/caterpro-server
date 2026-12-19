import { ObjectId, type Collection, type Filter } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type { PackageDocument } from "../package/package.model.js";
import { normalizeRoleValue } from "../profile/profile.service.js";
import type {
  BookingDecision,
  BookingDocument,
  BookingResponse,
  BookingStatus,
  CreateBookingInput,
  ListBookingsQuery,
  PaymentStatus,
  UpdateBookingStatusInput,
} from "./booking.model.js";

function bookings(): Collection<BookingDocument> {
  return getDB().collection<BookingDocument>("bookings");
}

function packages(): Collection<PackageDocument> {
  return getDB().collection<PackageDocument>("packages");
}

function parseBookingId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid booking id");
  }
  return new ObjectId(id);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface UserLookup {
  name?: string;
  email?: string;
  businessInfo?: { businessName?: string };
}

function serializeBooking(
  doc: BookingDocument,
  users: Map<string, UserLookup>
): BookingResponse {
  const customer = users.get(doc.customerId);
  const manager = users.get(doc.managerId);
  return {
    _id: doc._id.toString(),
    customerId: doc.customerId,
    managerId: doc.managerId,
    ...(customer?.name ? { customerName: customer.name } : {}),
    ...(customer?.email ? { customerEmail: customer.email } : {}),
    ...(manager?.name ? { managerName: manager.name } : {}),
    ...(manager?.businessInfo?.businessName
      ? { managerBusinessName: manager.businessInfo.businessName }
      : {}),
    packageId: doc.packageId.toString(),
    packageSnapshot: doc.packageSnapshot,
    eventType: doc.eventType,
    eventDate: doc.eventDate,
    location: doc.location,
    guestCount: doc.guestCount,
    ...(doc.specialInstructions
      ? { specialInstructions: doc.specialInstructions }
      : {}),
    totalAmount: doc.totalAmount,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    ...(doc.paidAt ? { paidAt: doc.paidAt } : {}),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt ?? doc.createdAt,
  };
}

async function enrichBookings(docs: BookingDocument[]): Promise<BookingResponse[]> {
  const ids = new Set<string>();
  for (const doc of docs) {
    if (ObjectId.isValid(doc.customerId)) ids.add(doc.customerId);
    if (ObjectId.isValid(doc.managerId)) ids.add(doc.managerId);
  }

  const users = new Map<string, UserLookup>();
  if (ids.size > 0) {
    const docsFound = await getDB()
      .collection("user")
      .find(
        { _id: { $in: [...ids].map((id) => new ObjectId(id)) } },
        { projection: { name: 1, email: 1, businessInfo: 1 } }
      )
      .toArray();

    for (const user of docsFound) {
      users.set(String(user._id), {
        name: user.name ? String(user.name) : undefined,
        email: user.email ? String(user.email) : undefined,
        ...(user.businessInfo ? { businessInfo: user.businessInfo } : {}),
      });
    }
  }

  return docs.map((doc) => serializeBooking(doc, users));
}

async function findBooking(id: string): Promise<BookingDocument> {
  const doc = await bookings().findOne({ _id: parseBookingId(id) });
  if (!doc) throw new AppError(404, "Booking not found");
  return doc;
}

async function findOwnedBooking(
  id: string,
  managerId: string
): Promise<BookingDocument> {
  const doc = await findBooking(id);
  if (doc.managerId !== managerId) {
    throw new AppError(403, "You can only manage bookings for your own packages");
  }
  return doc;
}

export async function createBooking(
  customerId: string,
  input: CreateBookingInput
): Promise<BookingResponse> {
  if (!ObjectId.isValid(input.packageId)) {
    throw new AppError(400, "Invalid package id");
  }

  const startOfTodayUtc = new Date();
  startOfTodayUtc.setUTCHours(0, 0, 0, 0);
  if (input.eventDate.getTime() < startOfTodayUtc.getTime()) {
    throw new AppError(400, "Event date cannot be in the past");
  }

  const pkg = await packages().findOne({
    _id: new ObjectId(input.packageId),
    isDeleted: false,
  });
  if (!pkg) throw new AppError(404, "Package not found");
  if (pkg.isAvailable === false) {
    throw new AppError(409, "This package is not currently available for booking");
  }
  if (input.guestCount < pkg.minGuests) {
    throw new AppError(
      400,
      `Guest count must be at least ${pkg.minGuests} for this package`
    );
  }
  if (pkg.managerId && ObjectId.isValid(pkg.managerId)) {
    const manager = await getDB()
      .collection("user")
      .findOne(
        { _id: new ObjectId(pkg.managerId) },
        { projection: { status: 1 } }
      );
    const managerStatus = String(manager?.status ?? "active").toLowerCase();
    if (!manager || managerStatus !== "active") {
      throw new AppError(409, "This package is not currently available for booking");
    }
  }

  const now = new Date();
  const totalAmount = Math.round(pkg.pricePerPerson * input.guestCount);

  const doc: BookingDocument = {
    _id: new ObjectId(),
    customerId,
    managerId: pkg.managerId ?? "",
    packageId: pkg._id,
    packageSnapshot: {
      name: pkg.name,
      image: pkg.image,
      pricePerPerson: pkg.pricePerPerson,
      minGuests: pkg.minGuests,
      menuItems: (pkg.menuItems ?? []).map((item) => ({ ...item })),
    },
    eventType: input.eventType,
    eventDate: input.eventDate,
    location: input.location,
    guestCount: input.guestCount,
    ...(input.specialInstructions
      ? { specialInstructions: input.specialInstructions }
      : {}),
    totalAmount,
    status: "Pending",
    paymentStatus: "Unpaid",
    createdAt: now,
    updatedAt: now,
  };

  await bookings().insertOne(doc);
  const [result] = await enrichBookings([doc]);
  return result;
}

export async function getCustomerBookings(
  customerId: string
): Promise<BookingResponse[]> {
  const docs = await bookings()
    .find({ customerId })
    .sort({ createdAt: -1 })
    .toArray();
  return enrichBookings(docs);
}

export async function getManagerBookings(
  managerId: string,
  status?: string
): Promise<BookingResponse[]> {
  const filter: Filter<BookingDocument> = { managerId };
  if (status && status !== "All") {
    filter.status = status as BookingStatus;
  }
  const docs = await bookings()
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  return enrichBookings(docs);
}

export async function getAllBookings(
  query: ListBookingsQuery = {}
): Promise<BookingResponse[]> {
  const filter: Filter<BookingDocument> = {};

  if (query.status && query.status !== "All") {
    filter.status = query.status as BookingStatus;
  }
  if (query.paymentStatus && query.paymentStatus !== "All") {
    filter.paymentStatus = query.paymentStatus as PaymentStatus;
  }
  if (query.managerId) filter.managerId = query.managerId;
  if (query.customerId) filter.customerId = query.customerId;

  if (query.date) {
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(query.date);
    const parsed = new Date(
      dateOnly ? `${query.date}T00:00:00.000Z` : query.date
    );
    if (!Number.isNaN(parsed.getTime())) {
      const start = new Date(
        Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
      );
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      filter.eventDate = { $gte: start, $lt: end };
    }
  }

  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: "i" };
    const matchedUsers = await getDB()
      .collection("user")
      .find(
        {
          $or: [
            { name: regex },
            { email: regex },
            { "businessInfo.businessName": regex },
          ],
        },
        { projection: { _id: 1 } }
      )
      .toArray();
    const ids = matchedUsers.map((user) => String(user._id));
    const searchConditions: Record<string, unknown>[] = [
      { "packageSnapshot.name": regex },
      { eventType: regex },
      { location: regex },
    ];
    if (ids.length > 0) {
      searchConditions.push({ customerId: { $in: ids } });
      searchConditions.push({ managerId: { $in: ids } });
    }
    filter.$or = searchConditions;
  }

  const docs = await bookings()
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  return enrichBookings(docs);
}

export async function getCompletedUnpaidBookings(
  managerId?: string
): Promise<BookingResponse[]> {
  const filter: Filter<BookingDocument> = {
    status: "Completed",
    paymentStatus: { $ne: "Paid" },
  };
  if (managerId) filter.managerId = managerId;

  const docs = await bookings()
    .find(filter)
    .sort({ eventDate: -1, createdAt: -1 })
    .toArray();
  return enrichBookings(docs);
}

export async function getBookingById(
  id: string,
  actor: { id: string; role: string }
): Promise<BookingResponse> {
  const doc = await findBooking(id);
  const role = normalizeRoleValue(actor.role);
  if (role === "CUSTOMER" && doc.customerId !== actor.id) {
    throw new AppError(403, "You can only view your own bookings");
  }
  if (role === "MANAGER" && doc.managerId !== actor.id) {
    throw new AppError(403, "You can only view bookings for your own packages");
  }
  const [result] = await enrichBookings([doc]);
  return result;
}

export async function cancelBooking(
  id: string,
  customerId: string
): Promise<BookingResponse> {
  const doc = await findBooking(id);
  if (doc.customerId !== customerId) {
    throw new AppError(403, "You can only cancel your own bookings");
  }
  if (doc.status !== "Pending") {
    throw new AppError(409, "Only Pending bookings can be cancelled");
  }

  await bookings().updateOne(
    { _id: doc._id },
    { $set: { status: "Cancelled", updatedAt: new Date() } }
  );
  const updated = await findBooking(id);
  const [result] = await enrichBookings([updated]);
  return result;
}

export async function decideBooking(
  id: string,
  managerId: string,
  decision: BookingDecision
): Promise<BookingResponse> {
  const doc = await findOwnedBooking(id, managerId);
  if (doc.status !== "Pending") {
    throw new AppError(
      409,
      decision === "accept"
        ? "Only Pending booking requests can be accepted"
        : "Only Pending booking requests can be rejected"
    );
  }
  const nextStatus: BookingStatus = decision === "accept" ? "Confirmed" : "Rejected";
  await bookings().updateOne(
    { _id: doc._id },
    { $set: { status: nextStatus, updatedAt: new Date() } }
  );
  const updated = await findBooking(id);
  const [result] = await enrichBookings([updated]);
  return result;
}

export async function acceptBooking(
  id: string,
  managerId: string
): Promise<BookingResponse> {
  return decideBooking(id, managerId, "accept");
}

export async function rejectBooking(
  id: string,
  managerId: string
): Promise<BookingResponse> {
  return decideBooking(id, managerId, "reject");
}

export async function assignManager(
  id: string,
  managerId: string
): Promise<BookingResponse> {
  const doc = await findBooking(id);
  const trimmed = managerId.trim();
  if (!ObjectId.isValid(trimmed)) {
    throw new AppError(400, "Invalid manager id");
  }
  const manager = await getDB()
    .collection("user")
    .findOne(
      {
        _id: new ObjectId(trimmed),
        role: { $regex: /^manager$/i },
      },
      { projection: { _id: 1 } }
    );
  if (!manager) {
    throw new AppError(400, "Selected user is not a manager");
  }

  await bookings().updateOne(
    { _id: doc._id },
    { $set: { managerId: trimmed, updatedAt: new Date() } }
  );
  const updated = await findBooking(id);
  const [result] = await enrichBookings([updated]);
  return result;
}

const NEXT_EVENT_STATUS: Partial<Record<BookingStatus, BookingStatus>> = {
  Confirmed: "Preparation",
  Preparation: "In Progress",
  "In Progress": "Completed",
};

export async function updateBookingStatus(
  id: string,
  input: UpdateBookingStatusInput,
  actor: { id: string; role: string }
): Promise<BookingResponse> {
  const doc = await findBooking(id);
  if (normalizeRoleValue(actor.role) === "MANAGER" && doc.managerId !== actor.id) {
    throw new AppError(403, "You can only update bookings for your own packages");
  }

  const expected = NEXT_EVENT_STATUS[doc.status];
  if (!expected) {
    throw new AppError(
      409,
      `Event status cannot be advanced from "${doc.status}"`
    );
  }
  if (input.status !== expected) {
    throw new AppError(
      409,
      `Event status can only move from "${doc.status}" to "${expected}"`
    );
  }

  await bookings().updateOne(
    { _id: doc._id },
    { $set: { status: input.status, updatedAt: new Date() } }
  );
  const updated = await findBooking(id);
  const [result] = await enrichBookings([updated]);
  return result;
}
