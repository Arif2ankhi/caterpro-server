import { z } from "zod";
import type { UserProfileResponse } from "../profile/profile.model.js";

export type AdminUserResponse = UserProfileResponse;

export interface AdminManagerResponse extends AdminUserResponse {
  packageCount: number;
  activePackageCount: number;
  bookingCount: number;
  completedBookingCount: number;
  totalRevenue: number;
}

export interface AdminPackageResponse {
  _id: string;
  managerId?: string;
  managerName?: string;
  managerBusinessName?: string;
  image: string;
  name: string;
  description: string;
  category: string;
  pricePerPerson: number;
  minGuests: number;
  isMostRequested: boolean;
  isAvailable: boolean;
  isDeleted: boolean;
  menuItems: Array<{
    name: string;
    description?: string;
    category?: string;
    image?: string;
  }>;
  additionalInfo?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminStatsResponse {
  totalUsers: number;
  totalCustomers: number;
  totalManagers: number;
  totalAdmins: number;
  activeUsers: number;
  totalPackages: number;
  activePackages: number;
  totalBookings: number;
  completedBookings: number;
  bookingsByStatus: Record<string, number>;
  awaitingPaymentCount: number;
  awaitingPaymentAmount: number;
  totalRevenue: number;
  paidTransactions: number;
  pendingTransactions: number;
  totalTransactions: number;
}

export const listUsersQuerySchema = z.object({
  role: z.string().trim().optional(),
  status: z.string().trim().optional(),
  search: z.string().trim().optional(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(["CUSTOMER", "MANAGER", "ADMIN"], {
    message: "Invalid role",
  }),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "inactive"], {
    message: "Status must be active or inactive",
  }),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
