import type { Document, Filter } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import type { BookingDocument } from "../booking/booking.model.js";
import type {
  AdminDashboardStats,
  AwaitingPaymentBooking,
  AwaitingPaymentSummary,
  BookingAnalytics,
  ManagerDashboardStats,
} from "./dashboard.model.js";

const roleRegex = (role: string) => ({ $regex: new RegExp(`^${role}$`, "i") });
const SUCCESSFUL_TRANSACTION_STATUSES = ["Succeeded", "Paid"];

async function revenueReceived(
  match: Record<string, unknown>
): Promise<{ total: number; count: number }> {
  const rows = await getDB()
    .collection("transactions")
    .aggregate<{ total: number; count: number }>([
      {
        $match: {
          ...match,
          status: { $in: SUCCESSFUL_TRANSACTION_STATUSES },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ])
    .toArray();
  return { total: rows[0]?.total ?? 0, count: rows[0]?.count ?? 0 };
}

interface BookingAnalyticsFacets {
  monthlyRevenue?: BookingAnalytics["monthlyRevenue"];
  statusDistribution?: BookingAnalytics["statusDistribution"];
  bookingsPerManager?: BookingAnalytics["bookingsPerManager"];
  popularPackages?: BookingAnalytics["popularPackages"];
  awaitingSummary?: Array<{ count: number; totalAmount: number }>;
  awaitingBookings?: AwaitingPaymentBooking[];
}

async function getBookingAnalytics(
  match: Filter<BookingDocument> = {}
): Promise<BookingAnalytics> {
  const pipeline: Document[] = [
    ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
    {
      $facet: {
        // 1. Bookings per catering manager (+ manager name/email lookup)
        bookingsPerManager: [
          {
            $group: {
              _id: "$managerId",
              bookingCount: { $sum: 1 },
              paidRevenue: {
                $sum: {
                  $cond: [{ $eq: ["$paymentStatus", "Paid"] }, "$totalAmount", 0],
                },
              },
              completedCount: {
                $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
              },
            },
          },
          {
            $addFields: {
              managerObjectId: {
                $convert: {
                  input: "$_id",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
            },
          },
          {
            $lookup: {
              from: "user",
              localField: "managerObjectId",
              foreignField: "_id",
              as: "manager",
            },
          },
          { $unwind: { path: "$manager", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              managerId: { $ifNull: ["$_id", ""] },
              managerName: "$manager.name",
              managerEmail: "$manager.email",
              bookingCount: 1,
              paidRevenue: 1,
              completedCount: 1,
            },
          },
          { $sort: { bookingCount: -1, paidRevenue: -1 } },
        ],

        // 2. Monthly revenue from paid bookings, sorted chronologically
        monthlyRevenue: [
          { $match: { paymentStatus: "Paid" } },
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
              },
              revenue: { $sum: "$totalAmount" },
              bookings: { $sum: 1 },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
          {
            $project: {
              _id: 0,
              year: "$_id.year",
              month: "$_id.month",
              revenue: 1,
              bookings: 1,
            },
          },
        ],

        // 3. Booking status distribution
        statusDistribution: [
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $project: { _id: 0, status: "$_id", count: 1 } },
          { $sort: { count: -1, status: 1 } },
        ],

        // 4. Most popular packages: count + revenue, top 5, package lookup
        popularPackages: [
          {
            $group: {
              _id: "$packageId",
              bookings: { $sum: 1 },
              revenue: { $sum: "$totalAmount" },
              snapshotName: { $first: "$packageSnapshot.name" },
            },
          },
          { $sort: { bookings: -1, revenue: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "packages",
              localField: "_id",
              foreignField: "_id",
              as: "pkg",
            },
          },
          { $unwind: { path: "$pkg", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              packageId: { $toString: "$_id" },
              packageName: { $ifNull: ["$pkg.name", "$snapshotName"] },
              category: "$pkg.category",
              pricePerPerson: "$pkg.pricePerPerson",
              bookings: 1,
              revenue: 1,
            },
          },
        ],

        // 6. Completed bookings awaiting payment (count + amount)
        awaitingSummary: [
          { $match: { status: "Completed", paymentStatus: { $ne: "Paid" } } },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              totalAmount: { $sum: "$totalAmount" },
            },
          },
          { $project: { _id: 0, count: 1, totalAmount: 1 } },
        ],

        // Summary list of completed bookings awaiting payment
        awaitingBookings: [
          { $match: { status: "Completed", paymentStatus: { $ne: "Paid" } } },
          { $sort: { eventDate: -1, createdAt: -1 } },
          { $limit: 10 },
          {
            $addFields: {
              customerObjectId: {
                $convert: {
                  input: "$customerId",
                  to: "objectId",
                  onError: null,
                  onNull: null,
                },
              },
            },
          },
          {
            $lookup: {
              from: "user",
              localField: "customerObjectId",
              foreignField: "_id",
              as: "customer",
            },
          },
          { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: { $toString: "$_id" },
              customerId: 1,
              customerName: "$customer.name",
              customerEmail: "$customer.email",
              packageName: "$packageSnapshot.name",
              eventType: 1,
              eventDate: 1,
              guestCount: 1,
              totalAmount: 1,
              status: 1,
              paymentStatus: 1,
              createdAt: 1,
            },
          },
        ],
      },
    },
  ];

  const [facets] = await getDB()
    .collection("bookings")
    .aggregate<BookingAnalyticsFacets>(pipeline)
    .toArray();

  const summaryRow = facets?.awaitingSummary?.[0];
  const completedAwaitingPayment: AwaitingPaymentSummary = {
    count: summaryRow?.count ?? 0,
    totalAmount: summaryRow?.totalAmount ?? 0,
    bookings: facets?.awaitingBookings ?? [],
  };

  return {
    monthlyRevenue: facets?.monthlyRevenue ?? [],
    statusDistribution: facets?.statusDistribution ?? [],
    bookingsPerManager: facets?.bookingsPerManager ?? [],
    popularPackages: facets?.popularPackages ?? [],
    completedAwaitingPayment,
  };
}

export async function getManagerStats(
  managerId: string
): Promise<ManagerDashboardStats> {
  const db = getDB();
  const bookings = db.collection("bookings");

  const [
    totalPackages,
    totalBookingRequests,
    confirmedBookings,
    completedEvents,
    completedAwaitingPayment,
    revenue,
    analytics,
  ] = await Promise.all([
    db
      .collection("packages")
      .countDocuments({ managerId, isDeleted: { $ne: true } }),
    bookings.countDocuments({ managerId }),
    bookings.countDocuments({
      managerId,
      status: { $in: ["Confirmed", "Preparation", "In Progress"] },
    }),
    bookings.countDocuments({ managerId, status: "Completed" }),
    bookings.countDocuments({
      managerId,
      status: "Completed",
      paymentStatus: { $ne: "Paid" },
    }),
    revenueReceived({ managerId }),
    getBookingAnalytics({ managerId }),
  ]);

  return {
    totalPackages,
    totalBookingRequests,
    confirmedBookings,
    completedEvents,
    totalRevenue: revenue.total,
    completedAwaitingPayment,
    successfulTransactions: revenue.count,
    analytics,
  };
}

export async function getAdminStats(): Promise<AdminDashboardStats> {
  const db = getDB();
  const users = db.collection("user");

  const [
    totalCustomers,
    totalManagers,
    totalPackages,
    totalBookings,
    totalCompletedEvents,
    revenue,
    analytics,
  ] = await Promise.all([
    users.countDocuments({ role: roleRegex("customer") }),
    users.countDocuments({ role: roleRegex("manager") }),
    db.collection("packages").countDocuments({ isDeleted: { $ne: true } }),
    db.collection("bookings").countDocuments({}),
    db.collection("bookings").countDocuments({ status: "Completed" }),
    revenueReceived({}),
    getBookingAnalytics(),
  ]);

  return {
    totalCustomers,
    totalManagers,
    totalPackages,
    totalBookings,
    totalCompletedEvents,
    totalRevenueReceived: revenue.total,
    analytics,
  };
}
