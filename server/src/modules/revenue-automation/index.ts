// server/src/modules/revenue-automation/index.ts
import { Router } from "express";
import paymentRoutes from "./payments/payment.routes";
import reminderRoutes from "./reminders/reminder.routes";

const router = Router();

router.use(paymentRoutes);
router.use(reminderRoutes);

export default router;