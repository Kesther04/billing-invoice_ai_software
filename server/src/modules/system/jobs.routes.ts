// server/src/modules/system/jobs.routes.ts
import { Router } from "express";
import { getJobsHealth, getJobsHealthForQueue } from "./jobs.controller";
import { requireAdminToken } from "../../shared/middlewares/adminToken.middleware";

const router = Router();

router.use(requireAdminToken); // spans every tenant, so a customer login must not open it

router.get("/",             getJobsHealth);
router.get("/:queueName",   getJobsHealthForQueue);

export default router;