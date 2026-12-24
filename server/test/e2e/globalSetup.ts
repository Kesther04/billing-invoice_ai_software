import { execFileSync } from "node:child_process";
import { TEMPLATE_DB_URL } from "./target";

/** Brings the template database up to date once; each test file clones it. */
export default function setup(): void {
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: TEMPLATE_DB_URL, DIRECT_URL: TEMPLATE_DB_URL },
    stdio: "pipe",
  });
}
