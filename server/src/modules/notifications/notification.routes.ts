// src/modules/notifications/notification.routes.ts
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../users";
import { validateBody } from "../../shared/middlewares/validate.middleware";
import { sendUnexpectedError } from "../../shared/utils/httpError";
import { listNotifications, markSeen } from "./notification.repository";

const router = Router();
router.use(requireAuth);

/** GET /notifications — the latest ones plus the unread count. Polled by the top bar. */
router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    res.status(200).json(await listNotifications(req.user!.sub, req.user!.organizationId));
  } catch (err) {
    sendUnexpectedError(err, req, res);
  }
});

const seenSchema = z.object({ upTo: z.iso.datetime() });

/** POST /notifications/seen — `upTo` is the newest one on the user's screen,
 *  so one that arrives in the meantime still counts as new. */
router.post("/seen", validateBody(seenSchema), async (req: Request, res: Response): Promise<void> => {
  try {
    await markSeen(req.user!.sub, new Date(Math.min(Date.parse(req.body.upTo), Date.now())));
    res.status(204).send();
  } catch (err) {
    sendUnexpectedError(err, req, res);
  }
});

export default router;
