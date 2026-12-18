// server/src/modules/system/jobs.routes.ts
import { Router } from "express";
import { getJobsHealth, getJobsHealthForQueue } from "./jobs.controller";
import { authMiddleware } from "../../shared/middlewares/auth.middleware";

const router = Router();

router.use(authMiddleware);

router.get("/",             getJobsHealth);
router.get("/:queueName",   getJobsHealthForQueue);

export default router;