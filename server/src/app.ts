// server/src/app.ts
import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { authRouter } from "./modules/users";
import  billRouter  from "./modules/billing";
import revRouter from "./modules/revenue-intelligence";
import {clientRouter} from "./modules/clients";
import cookieParser from "cookie-parser";
import { errorMiddleware } from "./shared/middlewares/error.middleware";
import revenueAutomationRouter from "./modules/revenue-automation";
import jobsRouter from "./modules/system/jobs.routes";

// express configuration
const app = express();

const normalizeOrigin = (value: string) => value.replace(/\/+$/, "");

const allowedOrigins = Array.from(new Set([
  "http://localhost:5173",
  normalizeOrigin(env.FRONTEND_URL),
]));

// CORS must run before body parsing — otherwise a parser error (e.g. a
// request body over the size limit) short-circuits before CORS headers
// are ever attached, and the browser reports it as a CORS failure instead
// of showing the real error (a 413, in this case).
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  preflightContinue: false,
  optionsSuccessStatus: 204,
}));

// Cookie Middleware
app.use(cookieParser());

// JSON middleware — raised from Express's 100kb default so an invoice
// carrying a base64 logo (the validator caps the logo string at ~1.5MB)
// doesn't get rejected before it even reaches the route.
app.use(express.json({ limit: "3mb" }));

app.get("/", (_, res) => {
  res.json({message: "Welcome to the TraqBill AI server!"});
});

// module routers mounted
app.use("/auth", authRouter); // Mount all auth routes under /auth
app.use("/billing", billRouter ); // Mount all invoice and AI routes under /billing
app.use("/revenue", revRouter); // Mount all revenue analytics routes under /revenue
app.use("/clients", clientRouter); // Mount all client routes under /clients
app.use("/", revenueAutomationRouter); // Mounts /payment-links and /payments/webhook
app.use("/admin/jobs", jobsRouter); // Queue health — counts, stuck jobs, recent failures

// rate limiting
// (add rate-limit.middleware here if/when it's wired in)

// error handling — must be the LAST app.use() so it catches everything
// above it, including body-parser errors like the 413 you just hit.
app.use(errorMiddleware);

export default app;