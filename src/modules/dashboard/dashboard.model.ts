export interface ManagerDashboardStats {
  totalPackages: number;
  totalBookingRequests: number;
  confirmedBookings: number;
  completedEvents: number;
  totalRevenue: number;
  completedAwaitingPayment: number;
  successfulTransactions: number;
}

export interface AdminDashboardStats {
  totalCustomers: number;
  totalManagers: number;
  totalPackages: number;
  totalBookings: number;
  totalCompletedEvents: number;
  totalRevenueReceived: number;
}
