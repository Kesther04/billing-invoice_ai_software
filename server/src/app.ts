// server/src/app.ts
import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { accountRouter, authRouter } from "./modules/users";
import searchRouter from "./modules/search/search.routes";
import notificationRouter from "./modules/notifications/notification.routes";
import  billRouter  from "./modules/billing";
import revRouter from "./modules/revenue-intelligence";
import {clientRouter} from "./modules/clients";
import cookieParser from "cookie-parser";
import { errorMiddleware } from "./shared/middlewares/error.middleware";
import revenueAutomationRouter from "./modules/revenue-automation";
import jobsRouter from "./modules/system/jobs.routes";
import healthRouter from "./modules/system/health.routes";
import clientErrorsRouter from "./modules/system/clientErrors.routes";
import { requestLogger, securityHeaders } from "./shared/middlewares/requestLogger.middleware";
import { generalLimiter } from "./shared/middlewares/rate-limit.middleware";

// express configuration
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY ?? (env.NODE_ENV === "production" ? 1 : 0));

app.use(requestLogger);
app.use(securityHeaders);

const normalizeOrigin = (value: string) => value.replace(/\/+$/, "");

const allowedOrigins = Array.from(new Set([
  ...(env.NODE_ENV === "production" ? [] : ["http://localhost:5173"]),
  normalizeOrigin(env.FRONTEND_URL),
  ...env.CORS_EXTRA_ORIGINS.split(",").map((o) => normalizeOrigin(o.trim())).filter(Boolean),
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
      callback(Object.assign(new Error("This website isn't allowed to use the TraqBill API"), { status: 403 }));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  preflightContinue: false,
  optionsSuccessStatus: 204,
}));

// Never throttle health checks or Flutterwave: a dropped webhook is a
// payment nobody sees. The webhook checks its signature before doing any work.
app.use((req, res, next) =>
  req.path === "/health" || req.path === "/payments/webhook" ? next() : generalLimiter(req, res, next)
);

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
app.use("/account", accountRouter); // Settings page: profile, password, organization
app.use("/search", searchRouter); // Top bar search across invoices and clients
app.use("/notifications", notificationRouter); // The bell in the top bar
app.use("/billing", billRouter ); // Mount all invoice and AI routes under /billing
app.use("/revenue", revRouter); // Mount all revenue analytics routes under /revenue
app.use("/clients", clientRouter); // Mount all client routes under /clients
app.use("/health", healthRouter); // Uptime checks
app.use("/client-errors", clientErrorsRouter); // Crash reports from the React app
app.use("/admin/jobs", jobsRouter); // Queue health — operator only
// Last: it's mounted at "/", so its auth check catches every path below it.
app.use("/", revenueAutomationRouter); // Mounts /payment-links and /payments/webhook

// error handling — must be the LAST app.use() so it catches everything
// above it, including body-parser errors like the 413 you just hit.
app.use(errorMiddleware);

export default app;