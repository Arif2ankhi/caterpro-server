import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as bookingController from "./booking.controller.js";

const router = Router();

router.post(
  "/",
  verifyAuth,
  authorizeRoles("customer"),
  bookingController.createBooking
);
router.get(
  "/mine",
  verifyAuth,
  authorizeRoles("customer"),
  bookingController.getMyBookings
);
router.get(
  "/manager",
  verifyAuth,
  authorizeRoles("manager"),
  bookingController.getManagerBookings
);
router.get(
  "/admin",
  verifyAuth,
  authorizeRoles("admin"),
  bookingController.getAllBookings
);
router.get(
  "/",
  verifyAuth,
  authorizeRoles("admin"),
  bookingController.getAllBookings
);
router.get(
  "/:id",
  verifyAuth,
  authorizeRoles("customer", "manager", "admin"),
  bookingController.getBookingById
);
router.patch(
  "/:id/cancel",
  verifyAuth,
  authorizeRoles("customer"),
  bookingController.cancelBooking
);
router.patch(
  "/:id/decision",
  verifyAuth,
  authorizeRoles("manager"),
  bookingController.decideBooking
);
router.patch(
  "/:id/accept",
  verifyAuth,
  authorizeRoles("manager"),
  bookingController.acceptBooking
);
router.patch(
  "/:id/reject",
  verifyAuth,
  authorizeRoles("manager"),
  bookingController.rejectBooking
);
router.patch(
  "/:id/status",
  verifyAuth,
  authorizeRoles("manager", "admin"),
  bookingController.updateBookingStatus
);
router.patch(
  "/:id/assign-manager",
  verifyAuth,
  authorizeRoles("admin"),
  bookingController.assignManager
);

export default router;
