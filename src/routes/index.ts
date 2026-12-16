import { Router } from "express";
import { getDB } from "../infrastructure/db.js";
import categoryRoutes from "../modules/category/category.route.js";
import packageRoutes from "../modules/package/package.route.js";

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

router.use("/categories", categoryRoutes);
router.use("/packages", packageRoutes);

export default router;
