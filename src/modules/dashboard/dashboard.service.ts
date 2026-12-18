import { getDB } from "../../infrastructure/db.js";
import type {
  AdminDashboardStats,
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
  ]);

  return {
    totalPackages,
    totalBookingRequests,
    confirmedBookings,
    completedEvents,
    totalRevenue: revenue.total,
    completedAwaitingPayment,
    successfulTransactions: revenue.count,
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
  ] = await Promise.all([
    users.countDocuments({ role: roleRegex("customer") }),
    users.countDocuments({ role: roleRegex("manager") }),
    db.collection("packages").countDocuments({ isDeleted: { $ne: true } }),
    db.collection("bookings").countDocuments({}),
    db.collection("bookings").countDocuments({ status: "Completed" }),
    revenueReceived({}),
  ]);

  return {
    totalCustomers,
    totalManagers,
    totalPackages,
    totalBookings,
    totalCompletedEvents,
    totalRevenueReceived: revenue.total,
  };
}
