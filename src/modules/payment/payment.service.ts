import { ObjectId, type Collection, type Filter } from "mongodb";
import Stripe from "stripe";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import type { BookingDocument } from "../booking/booking.model.js";
import { getCompletedUnpaidBookings } from "../booking/booking.service.js";
import type {
  AdminPaymentsResponse,
  CheckoutSessionResponse,
  CreateCheckoutSessionInput,
  ListTransactionsQuery,
  ManagerPaymentsResponse,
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
  // Stripe test mode supports BDT; fall back to usd only if overridden via env.
  return (process.env.STRIPE_CURRENCY || "bdt").trim().toLowerCase();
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

let transactionIndexPromise: Promise<void> | null = null;

function transactions(): Collection<TransactionDocument> {
  return getDB().collection<TransactionDocument>("transactions");
}

async function ensureTransactionIndex(): Promise<void> {
  if (!transactionIndexPromise) {
    transactionIndexPromise = transactions()
      .createIndex(
        { transactionId: 1 },
        { unique: true, sparse: true, name: "transactionId_unique_sparse" }
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        transactionIndexPromise = null;
        console.error("Failed to ensure transactionId index", error);
        throw error;
      });
  }
  return transactionIndexPromise;
}

function isSuccessfulStatus(status: string): boolean {
  return status === "Succeeded" || status === "Paid";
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
      ...(doc.paidAt ? { paidAt: doc.paidAt } : {}),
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
    if (query.status === "Paid") {
      filter.status = { $in: ["Succeeded", "Paid"] } as unknown as TransactionStatus;
    } else {
      filter.status = query.status as TransactionStatus;
    }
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
      let existing: Stripe.Checkout.Session;
      try {
        existing = await stripe.checkout.sessions.retrieve(
          pendingTransaction.stripeSessionId
        );
      } catch (error) {
        console.error("Failed to retrieve pending checkout session", error);
        throw new AppError(
          502,
          "Could not verify your existing checkout session. Please try again in a moment."
        );
      }

      if (existing.payment_status === "paid") {
        throw new AppError(409, "This booking has already been paid");
      }
      if (existing.status === "open") {
        if (existing.url) {
          return { url: existing.url, sessionId: existing.id };
        }
        throw new AppError(502, "Stripe did not return a checkout URL");
      }
      if (existing.status !== "expired") {
        throw new AppError(
          409,
          "Your checkout session is still being processed. Please try again shortly."
        );
      }

      await transactions().updateOne(
        { _id: pendingTransaction._id, status: "Pending" },
        { $set: { status: "Failed" } }
      );
    }

    await getDB()
      .collection<BookingDocument>("bookings")
      .updateOne(
        { _id: booking._id, paymentStatus: "Pending" },
        { $set: { paymentStatus: "Failed", updatedAt: new Date() } }
      );
  }

  const previousPaymentStatus =
    booking.paymentStatus === "Pending" ? "Failed" : booking.paymentStatus;

  // Atomically claim the booking so concurrent requests cannot create
  // multiple open checkout sessions for the same booking.
  const claimed = await getDB()
    .collection<BookingDocument>("bookings")
    .findOneAndUpdate(
      { _id: booking._id, paymentStatus: previousPaymentStatus },
      { $set: { paymentStatus: "Pending", updatedAt: new Date() } }
    );
  if (!claimed) {
    throw new AppError(
      409,
      "A checkout session is already being created for this booking. Please try again."
    );
  }

  const currency = paymentCurrency();
  const baseUrl = clientUrl();
  const bookingId = booking._id.toString();

  try {
    await ensureTransactionIndex();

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
      success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${bookingId}`,
      cancel_url: `${baseUrl}/payment/cancel?booking_id=${bookingId}`,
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
        { _id: booking._id, paymentStatus: "Pending" },
        { $set: { paymentStatus: "Pending", updatedAt: now } }
      );

    return { url: session.url, sessionId: session.id };
  } catch (error) {
    await getDB()
      .collection<BookingDocument>("bookings")
      .updateOne(
        { _id: booking._id, paymentStatus: "Pending" },
        { $set: { paymentStatus: previousPaymentStatus, updatedAt: new Date() } }
      );
    throw error;
  }
}

export async function verifyCheckoutSession(
  customerId: string,
  input: VerifyPaymentInput
): Promise<VerifyPaymentResponse> {
  const booking = await findOwnedBooking(input.bookingId, customerId);
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(input.sessionId);

  if (session.metadata?.bookingId !== booking._id.toString()) {
    throw new AppError(409, "Checkout session does not match this booking");
  }
  if (
    session.metadata?.customerId &&
    session.metadata.customerId !== booking.customerId
  ) {
    throw new AppError(409, "Checkout session does not match this customer");
  }
  if (session.payment_status !== "paid") {
    throw new AppError(409, "Payment has not been completed yet");
  }

  const expectedAmount = Math.round(booking.totalAmount * 100);
  if (typeof session.amount_total === "number" && session.amount_total !== expectedAmount) {
    throw new AppError(409, "Paid amount does not match the booking total");
  }

  const userDoc = await getDB()
    .collection("user")
    .findOne({ _id: new ObjectId(booking.customerId) }, { projection: { name: 1, email: 1 } });

  const transaction = await transactions().findOne({
    stripeSessionId: input.sessionId,
  });

  const customerName = userDoc?.name ? String(userDoc.name) : undefined;
  const customerEmail = userDoc?.email ? String(userDoc.email) : undefined;
  const transactionId = (typeof session.payment_intent === "string" ? session.payment_intent : null) || session.id;
  const packageName = booking.packageSnapshot?.name;
  const eventDate = booking.eventDate;
  const guestCount = booking.guestCount;
  const amount = booking.totalAmount;
  const now = new Date();
  const paidAt = booking.paidAt ?? transaction?.paidAt ?? now;

  await ensureTransactionIndex();

  if (transaction) {
    const needsUpdate =
      !isSuccessfulStatus(transaction.status) ||
      transaction.transactionId !== transactionId ||
      !transaction.paidAt;
    if (needsUpdate) {
      await transactions().updateOne(
        { _id: transaction._id },
        {
          $set: {
            status: "Succeeded",
            transactionId,
            paidAt,
          },
        }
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
      status: "Succeeded",
      paidAt,
      createdAt: now,
    });
  }

  if (booking.paymentStatus !== "Paid" || !booking.paidAt) {
    await getDB()
      .collection<BookingDocument>("bookings")
      .updateOne(
        { _id: booking._id },
        {
          $set: {
            paymentStatus: "Paid",
            paidAt,
            updatedAt: now,
          },
        }
      );
  }

  return {
    bookingId: booking._id.toString(),
    paymentStatus: "Paid",
    ...(customerName ? { customerName } : {}),
    ...(customerEmail ? { customerEmail } : {}),
    transactionId,
    ...(packageName ? { packageName } : {}),
    eventDate,
    guestCount,
    amount,
    paidAt,
  };
}

export async function verifyPayment(
  customerId: string,
  input: VerifyPaymentInput
): Promise<VerifyPaymentResponse> {
  return verifyCheckoutSession(customerId, input);
}

export async function getManagerPayments(
  managerId: string
): Promise<ManagerPaymentsResponse> {
  const docs = await transactions()
    .find({ managerId })
    .sort({ createdAt: -1 })
    .toArray();
  const [transactionData, awaiting] = await Promise.all([
    enrichTransactions(docs),
    getCompletedUnpaidBookings(managerId),
  ]);

  const successful = docs.filter((doc) => isSuccessfulStatus(doc.status));
  const pending = docs.filter((doc) => doc.status === "Pending");

  return {
    transactions: transactionData,
    totalRevenueReceived: successful.reduce((sum, doc) => sum + doc.amount, 0),
    successfulTransactions: successful.length,
    pendingPayments: pending.length,
    pendingPaymentsAmount: pending.reduce((sum, doc) => sum + doc.amount, 0),
    completedAwaitingPayment: awaiting.length,
    completedAwaitingPaymentAmount: awaiting.reduce(
      (sum, booking) => sum + booking.totalAmount,
      0
    ),
    awaitingPaymentBookings: awaiting,
  };
}

export async function getAdminPayments(
  query: ListTransactionsQuery = {}
): Promise<AdminPaymentsResponse> {
  const filter: Filter<TransactionDocument> = {};
  if (query.status && query.status !== "All") {
    if (query.status === "Paid") {
      filter.status = { $in: ["Succeeded", "Paid"] } as unknown as TransactionStatus;
    } else {
      filter.status = query.status as TransactionStatus;
    }
  }

  const [allDocs, filteredDocs, awaiting] = await Promise.all([
    transactions().find({}).sort({ createdAt: -1 }).toArray(),
    transactions().find(filter).sort({ createdAt: -1 }).toArray(),
    getCompletedUnpaidBookings(),
  ]);
  const transactionData = await enrichTransactions(filteredDocs);

  const successful = allDocs.filter((doc) => isSuccessfulStatus(doc.status));
  const pending = allDocs.filter((doc) => doc.status === "Pending");

  return {
    transactions: transactionData,
    completedUnpaidBookings: awaiting,
    awaitingPaymentBookings: awaiting,
    totalRevenueReceived: successful.reduce((sum, doc) => sum + doc.amount, 0),
    successfulTransactions: successful.length,
    pendingPayments: pending.length,
    pendingPaymentsAmount: pending.reduce((sum, doc) => sum + doc.amount, 0),
    completedAwaitingPayment: awaiting.length,
    completedAwaitingPaymentAmount: awaiting.reduce(
      (sum, booking) => sum + booking.totalAmount,
      0
    ),
  };
}
