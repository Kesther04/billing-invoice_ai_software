// src/modules/search/search.routes.ts
import { Router, type Request, type Response } from "express";
import { requireAuth } from "../users";
import { sendUnexpectedError } from "../../shared/utils/httpError";
import { search } from "./search.repository";

const router = Router();

/** GET /search?q=acme — invoices and clients in the caller's organization. */
router.get("/", requireAuth, async (req: Request, res: Response): Promise<void> => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  if (q.length < 2) {
    res.status(400).json({ message: "Type at least 2 characters to search" });
    return;
  }
  try {
    res.status(200).json(await search(req.user!.organizationId, q));
  } catch (err) {
    sendUnexpectedError(err, req, res);
  }
});

export default router;
