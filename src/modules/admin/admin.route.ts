import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as bookingController from "../booking/booking.controller.js";
import * as adminController from "./admin.controller.js";

const router = Router();

router.use(verifyAuth, authorizeRoles("admin"));

router.get("/stats", adminController.getStats);
router.get("/users", adminController.listUsers);
router.patch("/users/:id/role", adminController.updateUserRole);
router.patch("/users/:id/status", adminController.updateUserStatus);
router.get("/managers", adminController.listManagers);
router.get("/packages", adminController.listPackages);
router.get("/bookings", bookingController.getAllBookings);

export default router;
