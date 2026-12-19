import { ObjectId, type Collection, type Filter } from "mongodb";
import { getDB } from "../../infrastructure/db.js";
import { AppError } from "../../infrastructure/error.middleware.js";
import { serializePackage } from "../package/package.service.js";
import type { PackageDocument } from "../package/package.model.js";
import { normalizeRoleValue, serializeUser } from "../profile/profile.service.js";
import type { UserDocument } from "../profile/profile.model.js";
import type {
  AdminManagerResponse,
  AdminPackageResponse,
  AdminStatsResponse,
  AdminUserResponse,
  ListUsersQuery,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
} from "./admin.model.js";

function users(): Collection<UserDocument> {
  return getDB().collection<UserDocument>("user");
}

function parseUserId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid user id");
  }
  return new ObjectId(id);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const roleRegex = (role: string) => ({ $regex: new RegExp(`^${role}$`, "i") });
const inactiveRegex = /^inactive$/i;

export async function getStats(): Promise<AdminStatsResponse> {
  const db = getDB();

  const [
    totalUsers,
    totalCustomers,
    totalManagers,
    totalAdmins,
    inactiveUsers,
    totalPackages,
    activePackages,
    totalBookings,
    bookingsByStatusRows,
    awaitingRows,
    revenueRows,
    transactionStatusRows,
  ] = await Promise.all([
    users().countDocuments({}),
    users().countDocuments({ role: roleRegex("customer") }),
    users().countDocuments({ role: roleRegex("manager") }),
    users().countDocuments({ role: roleRegex("admin") }),
    users().countDocuments({ status: inactiveRegex }),
    db.collection("packages").countDocuments({ isDeleted: { $ne: true } }),
    db
      .collection("packages")
      .countDocuments({ isDeleted: { $ne: true }, isAvailable: { $ne: false } }),
    db.collection("bookings").countDocuments({}),
    db
      .collection("bookings")
      .aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
    db
      .collection("bookings")
      .aggregate<{ count: number; amount: number }>([
        { $match: { status: "Completed", paymentStatus: { $ne: "Paid" } } },
        { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } },
      ])
      .toArray(),
    db
      .collection("transactions")
      .aggregate<{ total: number }>([
        { $match: { status: { $in: ["Succeeded", "Paid"] } } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
    db
      .collection("transactions")
      .aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const bookingsByStatus: Record<string, number> = {};
  for (const row of bookingsByStatusRows) {
    if (row._id) bookingsByStatus[row._id] = row.count;
  }

  const transactionCounts: Record<string, number> = {};
  for (const row of transactionStatusRows) {
    if (row._id) transactionCounts[row._id] = row.count;
  }

  return {
    totalUsers,
    totalCustomers,
    totalManagers,
    totalAdmins,
    activeUsers: Math.max(0, totalUsers - inactiveUsers),
    totalPackages,
    activePackages,
    totalBookings,
    completedBookings: bookingsByStatus.Completed ?? 0,
    bookingsByStatus,
    awaitingPaymentCount: awaitingRows[0]?.count ?? 0,
    awaitingPaymentAmount: awaitingRows[0]?.amount ?? 0,
    totalRevenue: revenueRows[0]?.total ?? 0,
    paidTransactions: (transactionCounts.Succeeded ?? 0) + (transactionCounts.Paid ?? 0),
    pendingTransactions: transactionCounts.Pending ?? 0,
    totalTransactions: Object.values(transactionCounts).reduce(
      (sum, count) => sum + count,
      0
    ),
  };
}

export async function listUsers(query: ListUsersQuery): Promise<AdminUserResponse[]> {
  const filter: Filter<UserDocument> = {};

  if (query.role && query.role !== "All") {
    filter.role = roleRegex(escapeRegex(query.role)) as unknown as string;
  }
  if (query.status && query.status !== "All") {
    if (query.status.toLowerCase() === "inactive") {
      filter.status = inactiveRegex as unknown as string;
    } else if (query.status.toLowerCase() === "active") {
      filter.$or = [
        { status: { $regex: /^active$/i } as unknown as string },
        { status: { $exists: false } },
      ];
    }
  }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const docs = await users().find(filter).sort({ createdAt: -1 }).toArray();
  return docs.map(serializeUser);
}

async function findTargetUser(id: string): Promise<UserDocument> {
  const doc = await users().findOne({ _id: parseUserId(id) });
  if (!doc) throw new AppError(404, "User not found");
  return doc;
}

export async function updateUserRole(
  id: string,
  input: UpdateUserRoleInput,
  actorId: string
): Promise<AdminUserResponse> {
  const target = await findTargetUser(id);
  const currentRole = normalizeRoleValue(target.role) as
    | "CUSTOMER"
    | "MANAGER"
    | "ADMIN";
  const nextRole = input.role;

  if (target._id.toString() === actorId && nextRole !== "ADMIN") {
    throw new AppError(409, "You cannot remove your own admin role");
  }

  if (currentRole === "ADMIN" && nextRole !== "ADMIN") {
    const adminCount = await users().countDocuments({ role: roleRegex("admin") });
    if (adminCount <= 1) {
      throw new AppError(409, "At least one admin account must remain active");
    }
  }

  await users().updateOne({ _id: target._id }, { $set: { role: nextRole } });
  const updated = await findTargetUser(id);
  return serializeUser(updated);
}

export async function updateUserStatus(
  id: string,
  input: UpdateUserStatusInput,
  actorId: string
): Promise<AdminUserResponse> {
  const target = await findTargetUser(id);

  if (target._id.toString() === actorId && input.status === "inactive") {
    throw new AppError(409, "You cannot deactivate your own account");
  }

  await users().updateOne(
    { _id: target._id },
    { $set: { status: input.status } }
  );
  const updated = await findTargetUser(id);
  return serializeUser(updated);
}

export async function listManagers(): Promise<AdminManagerResponse[]> {
  const db = getDB();
  const docs = await users()
    .find({ role: roleRegex("manager") as unknown as string })
    .sort({ createdAt: -1 })
    .toArray();

  const managerIds = docs.map((doc) => doc._id.toString());

  const [packageRows, bookingRows, revenueRows] = await Promise.all([
    db
      .collection("packages")
      .aggregate<{ _id: string; count: number; active: number }>([
        { $match: { managerId: { $in: managerIds }, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: "$managerId",
            count: { $sum: 1 },
            active: {
              $sum: { $cond: [{ $ne: ["$isAvailable", false] }, 1, 0] },
            },
          },
        },
      ])
      .toArray(),
    db
      .collection("bookings")
      .aggregate<{ _id: string; count: number; completed: number }>([
        { $match: { managerId: { $in: managerIds } } },
        {
          $group: {
            _id: "$managerId",
            count: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
            },
          },
        },
      ])
      .toArray(),
    db
      .collection("transactions")
      .aggregate<{ _id: string; total: number }>([
        { $match: { managerId: { $in: managerIds }, status: { $in: ["Succeeded", "Paid"] } } },
        { $group: { _id: "$managerId", total: { $sum: "$amount" } } },
      ])
      .toArray(),
  ]);

  const packageMap = new Map(packageRows.map((row) => [row._id, row]));
  const bookingMap = new Map(bookingRows.map((row) => [row._id, row]));
  const revenueMap = new Map(revenueRows.map((row) => [row._id, row.total]));

  return docs.map((doc) => {
    const id = doc._id.toString();
    const packages = packageMap.get(id);
    const bookings = bookingMap.get(id);
    return {
      ...serializeUser(doc),
      packageCount: packages?.count ?? 0,
      activePackageCount: packages?.active ?? 0,
      bookingCount: bookings?.count ?? 0,
      completedBookingCount: bookings?.completed ?? 0,
      totalRevenue: revenueMap.get(id) ?? 0,
    };
  });
}

export async function listAllPackages(): Promise<AdminPackageResponse[]> {
  const db = getDB();
  const docs = await db
    .collection<PackageDocument>("packages")
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  const managerIds = [
    ...new Set(
      docs
        .map((doc) => doc.managerId)
        .filter((id): id is string => Boolean(id && ObjectId.isValid(id)))
    ),
  ];

  const managers = managerIds.length
    ? await db
        .collection("user")
        .find(
          { _id: { $in: managerIds.map((id) => new ObjectId(id)) } },
          { projection: { name: 1, businessInfo: 1 } }
        )
        .toArray()
    : [];

  const managerMap = new Map(
    managers.map((manager) => [
      String(manager._id),
      {
        name: manager.name ? String(manager.name) : undefined,
        businessName: manager.businessInfo?.businessName
          ? String(manager.businessInfo.businessName)
          : undefined,
      },
    ])
  );

  return docs.map((doc) => {
    const manager = doc.managerId ? managerMap.get(doc.managerId) : undefined;
    return {
      ...serializePackage(doc),
      ...(manager?.name ? { managerName: manager.name } : {}),
      ...(manager?.businessName
        ? { managerBusinessName: manager.businessName }
        : {}),
    };
  });
}
