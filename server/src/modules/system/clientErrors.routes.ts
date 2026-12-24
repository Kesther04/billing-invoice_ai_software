// server/src/modules/system/clientErrors.routes.ts
import { Router } from "express";
import { z } from "zod";
import { validateBody } from "../../shared/middlewares/validate.middleware";
import { rateLimitMiddleware } from "../../shared/middlewares/rate-limit.middleware";
import { captureError } from "../../shared/utils/monitoring";

const schema = z.object({
  message: z.string().max(500),
  stack:   z.string().max(4000).optional(),
  page:    z.string().max(200).optional(),
});

const router = Router();

/** POST /client-errors: crashes in the React app. Public, because the sign-in
 *  and public invoice pages can crash too. */
router.post("/", rateLimitMiddleware({ windowMs: 60_000, max: 10 }), validateBody(schema), (req, res) => {
  const error = new Error(req.body.message);
  error.name = "ClientError";
  error.stack = req.body.stack;
  captureError(error, { source: "browser", requestId: req.id, page: req.body.page });
  res.status(204).send();
});

export default router;
