import { Router } from "express";
import { authorizeRoles, verifyAuth } from "../../infrastructure/auth.middleware.js";
import * as paymentController from "./payment.controller.js";

const router = Router();

router.post(
  "/create-checkout-session",
  verifyAuth,
  authorizeRoles("customer"),
  paymentController.createCheckoutSession
);
router.post(
  "/verify-session",
  verifyAuth,
  authorizeRoles("customer"),
  paymentController.verifySession
);
router.post(
  "/verify",
  verifyAuth,
  authorizeRoles("customer"),
  paymentController.verifyPayment
);
router.get(
  "/history",
  verifyAuth,
  authorizeRoles("customer"),
  paymentController.getCustomerHistory
);
router.get(
  "/manager",
  verifyAuth,
  authorizeRoles("manager"),
  paymentController.getManagerPayments
);
router.get(
  "/manager/history",
  verifyAuth,
  authorizeRoles("manager"),
  paymentController.getManagerHistory
);
router.get(
  "/admin",
  verifyAuth,
  authorizeRoles("admin"),
  paymentController.getAdminPayments
);
router.get(
  "/admin/history",
  verifyAuth,
  authorizeRoles("admin"),
  paymentController.getAdminHistory
);

export default router;
