export interface MonthlyRevenuePoint {
  year: number;
  month: number;
  revenue: number;
  bookings: number;
}

export interface StatusDistributionItem {
  status: string;
  count: number;
}

export interface ManagerBookingCount {
  managerId: string;
  managerName?: string;
  managerEmail?: string;
  bookingCount: number;
  paidRevenue: number;
  completedCount: number;
}

export interface PopularPackageStat {
  packageId: string;
  packageName: string;
  category?: string;
  pricePerPerson?: number;
  bookings: number;
  revenue: number;
}

export interface AwaitingPaymentBooking {
  _id: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  packageName?: string;
  eventType: string;
  eventDate: Date;
  guestCount: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  createdAt: Date;
}

export interface AwaitingPaymentSummary {
  count: number;
  totalAmount: number;
  bookings: AwaitingPaymentBooking[];
}

export interface BookingAnalytics {
  monthlyRevenue: MonthlyRevenuePoint[];
  statusDistribution: StatusDistributionItem[];
  bookingsPerManager: ManagerBookingCount[];
  popularPackages: PopularPackageStat[];
  completedAwaitingPayment: AwaitingPaymentSummary;
}

export interface ManagerDashboardStats {
  totalPackages: number;
  totalBookingRequests: number;
  confirmedBookings: number;
  completedEvents: number;
  totalRevenue: number;
  completedAwaitingPayment: number;
  successfulTransactions: number;
  analytics: BookingAnalytics;
}

export interface AdminDashboardStats {
  totalCustomers: number;
  totalManagers: number;
  totalPackages: number;
  totalBookings: number;
  totalCompletedEvents: number;
  totalRevenueReceived: number;
  analytics: BookingAnalytics;
}
