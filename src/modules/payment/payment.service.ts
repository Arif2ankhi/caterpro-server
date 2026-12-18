import { ObjectId, type Collection, type Filter } from "mongodb";
import Stripe from "stripe";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type { BookingDocument } from "../booking/booking.model.js";
import type {
  CheckoutSessionResponse,
  CreateCheckoutSessionInput,
  ListTransactionsQuery,
  TransactionDocument,
  TransactionResponse,
  TransactionStatus,
  VerifyPaymentInput,
  VerifyPaymentResponse,
} from "./payment.model.js";

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new AppError(500, "Stripe is not configured on the server");
  }
  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }
  return stripeClient;
}

function paymentCurrency(): string {
  return (process.env.STRIPE_CURRENCY || "usd").trim().toLowerCase();
}

function parseBookingId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid booking id");
  }
  return new ObjectId(id);
}

async function findOwnedBooking(
  bookingId: string,
  customerId: string
): Promise<BookingDocument> {
  const booking = await getDB()
    .collection<BookingDocument>("bookings")
    .findOne({ _id: parseBookingId(bookingId) });
  if (!booking) throw new AppError(404, "Booking not found");
  if (booking.customerId !== customerId) {
    throw new AppError(403, "You can only pay for your own bookings");
  }
  return booking;
}

function clientUrl(): string {
  return (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim();
}

function transactions(): Collection<TransactionDocument> {
  return getDB().collection<TransactionDocument>("transactions");
}

interface LookupUser {
  name?: string;
  email?: string;
}

async function enrichTransactions(
  docs: TransactionDocument[]
): Promise<TransactionResponse[]> {
  const bookingIds = [...new Set(docs.map((doc) => doc.bookingId.toString()))]
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const userIds = new Set<string>();
  for (const doc of docs) {
    if (ObjectId.isValid(doc.customerId)) userIds.add(doc.customerId);
    if (ObjectId.isValid(doc.managerId)) userIds.add(doc.managerId);
  }

  const [bookingDocs, userDocs] = await Promise.all([
    bookingIds.length > 0
      ? getDB()
          .collection("bookings")
          .find(
            { _id: { $in: bookingIds } },
            { projection: { packageSnapshot: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
    userIds.size > 0
      ? getDB()
          .collection("user")
          .find(
            { _id: { $in: [...userIds].map((id) => new ObjectId(id)) } },
            { projection: { name: 1, email: 1 } }
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  const packageNames = new Map<string, string>();
  for (const booking of bookingDocs) {
    const snapshot = booking.packageSnapshot as { name?: string } | undefined;
    if (snapshot?.name) packageNames.set(String(booking._id), snapshot.name);
  }

  const users = new Map<string, LookupUser>();
  for (const user of userDocs) {
    users.set(String(user._id), {
      name: user.name ? String(user.name) : undefined,
      email: user.email ? String(user.email) : undefined,
    });
  }

  return docs.map((doc) => {
    const customer = users.get(doc.customerId);
    const manager = users.get(doc.managerId);
    const bookingId = doc.bookingId.toString();
    return {
      _id: doc._id.toString(),
      bookingId,
      ...(packageNames.has(bookingId) ? { packageName: packageNames.get(bookingId) } : {}),
      customerId: doc.customerId,
      ...(customer?.name ? { customerName: customer.name } : {}),
      ...(customer?.email ? { customerEmail: customer.email } : {}),
      managerId: doc.managerId,
      ...(manager?.name ? { managerName: manager.name } : {}),
      amount: doc.amount,
      currency: doc.currency,
      paymentMethod: doc.paymentMethod,
      stripeSessionId: doc.stripeSessionId,
      transactionId: doc.transactionId,
      status: doc.status,
      createdAt: doc.createdAt,
    };
  });
}

export async function getCustomerTransactions(
  customerId: string
): Promise<TransactionResponse[]> {
  const docs = await transactions()
    .find({ customerId })
    .sort({ createdAt: -1 })
    .toArray();
  return enrichTransactions(docs);
}

export async function getManagerTransactions(
  managerId: string
): Promise<TransactionResponse[]> {
  const docs = await transactions()
    .find({ managerId })
    .sort({ createdAt: -1 })
    .toArray();
  return enrichTransactions(docs);
}

export async function getAllTransactions(
  query: ListTransactionsQuery = {}
): Promise<TransactionResponse[]> {
  const filter: Filter<TransactionDocument> = {};
  if (query.status && query.status !== "All") {
    filter.status = query.status as TransactionStatus;
  }
  const docs = await transactions()
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  return enrichTransactions(docs);
}

export async function createCheckoutSession(
  customerId: string,
  input: CreateCheckoutSessionInput
): Promise<CheckoutSessionResponse> {
  const booking = await findOwnedBooking(input.bookingId, customerId);

  if (booking.status !== "Completed") {
    throw new AppError(
      409,
      "Payment unlocks only after your event is marked Completed"
    );
  }
  if (booking.paymentStatus === "Paid") {
    throw new AppError(409, "This booking has already been paid");
  }

  const stripe = getStripe();

  if (booking.paymentStatus === "Pending") {
    const pendingTransaction = await transactions().findOne({
      bookingId: booking._id,
      status: "Pending",
    });

    if (pendingTransaction) {
      try {
        const existing = await stripe.checkout.sessions.retrieve(
          pendingTransaction.stripeSessionId
        );
        if (existing.status === "open" && existing.url) {
          return { url: existing.url, sessionId: existing.id };
        }
        if (existing.payment_status === "paid") {
          throw new AppError(409, "This booking has already been paid");
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
      }

      await transactions().updateOne(
        { _id: pendingTransaction._id },
        { $set: { status: "Failed" } }
      );
    }

    await getDB()
      .collection<BookingDocument>("bookings")
      .updateOne(
        { _id: booking._id },
        { $set: { paymentStatus: "Failed", updatedAt: new Date() } }
      );
  }

  const currency = paymentCurrency();
  const baseUrl = clientUrl();
  const bookingId = booking._id.toString();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: bookingId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency,
          unit_amount: Math.round(booking.totalAmount * 100),
          product_data: {
            name: `CaterPro — ${booking.packageSnapshot.name}`,
            description: `Full payment for ${booking.guestCount} guests (${booking.eventType})`,
          },
        },
      },
    ],
    metadata: {
      bookingId,
      customerId: booking.customerId,
      managerId: booking.managerId,
    },
    success_url: `${baseUrl}/dashboard/customer/bookings/${bookingId}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/dashboard/customer/bookings/${bookingId}?payment=cancelled`,
  });

  if (!session.url) {
    throw new AppError(502, "Stripe did not return a checkout URL");
  }

  const now = new Date();
  await transactions().insertOne({
    _id: new ObjectId(),
    bookingId: booking._id,
    customerId: booking.customerId,
    managerId: booking.managerId,
    amount: booking.totalAmount,
    currency,
    paymentMethod: "Stripe",
    stripeSessionId: session.id,
    transactionId: `txn_${session.id}`,
    status: "Pending",
    createdAt: now,
  });

  await getDB()
    .collection<BookingDocument>("bookings")
    .updateOne(
      { _id: booking._id },
      { $set: { paymentStatus: "Pending", updatedAt: now } }
    );

  return { url: session.url, sessionId: session.id };
}

export async function verifyPayment(
  customerId: string,
  input: VerifyPaymentInput
): Promise<VerifyPaymentResponse> {
  const booking = await findOwnedBooking(input.bookingId, customerId);
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId);

  if (
    session.metadata?.bookingId &&
    session.metadata.bookingId !== booking._id.toString()
  ) {
    throw new AppError(409, "Checkout session does not match this booking");
  }

  if (session.payment_status !== "paid") {
    throw new AppError(409, "Payment has not been completed yet");
  }

  const expectedAmount = Math.round(booking.totalAmount * 100);
  if (typeof session.amount_total === "number" && session.amount_total !== expectedAmount) {
    throw new AppError(409, "Paid amount does not match the booking total");
  }

  const transaction = await transactions().findOne({
    stripeSessionId: input.sessionId,
  });

  const transactionId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : transaction?.transactionId || `txn_${session.id}`;
  const now = new Date();

  if (transaction) {
    if (transaction.status !== "Paid") {
      await transactions().updateOne(
        { _id: transaction._id },
        { $set: { status: "Paid", transactionId, createdAt: now } }
      );
    }
  } else {
    await transactions().insertOne({
      _id: new ObjectId(),
      bookingId: booking._id,
      customerId: booking.customerId,
      managerId: booking.managerId,
      amount: booking.totalAmount,
      currency: session.currency || paymentCurrency(),
      paymentMethod: "Stripe",
      stripeSessionId: session.id,
      transactionId,
      status: "Paid",
      createdAt: now,
    });
  }

  if (booking.paymentStatus !== "Paid") {
    await getDB()
      .collection<BookingDocument>("bookings")
      .updateOne(
        { _id: booking._id },
        { $set: { paymentStatus: "Paid", updatedAt: now } }
      );
  }

  return {
    bookingId: booking._id.toString(),
    paymentStatus: "Paid",
    transactionId,
  };
}
