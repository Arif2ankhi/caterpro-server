import { Router } from "express";
import { getDB } from "../infrastructure/db.js";
import adminRoutes from "../modules/admin/admin.route.js";
import aiRoutes from "../modules/ai/ai.route.js";
import bookingRoutes from "../modules/booking/booking.route.js";
import categoryRoutes from "../modules/category/category.route.js";
import dashboardRoutes from "../modules/dashboard/dashboard.route.js";
import packageRoutes from "../modules/package/package.route.js";
import paymentRoutes from "../modules/payment/payment.route.js";
import profileRoutes from "../modules/profile/profile.route.js";


const router = Router();

router.get("/health", async (_req, res) => {
  let dbStatus: "connected" | "disconnected" = "disconnected";
  try {
    await getDB().command({ ping: 1 });
    dbStatus = "connected";
  } catch {
    dbStatus = "disconnected";
  }

  res.json({
    success: true,
    data: {
      status: "ok",
      service: "caterpro-api",
      version: "1.0.0",
      db: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
});

router.use("/admin", adminRoutes);
router.use("/ai", aiRoutes);
router.use("/bookings", bookingRoutes);
router.use("/categories", categoryRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/packages", packageRoutes);
router.use("/payments", paymentRoutes);
router.use("/profile", profileRoutes);


export default router;
