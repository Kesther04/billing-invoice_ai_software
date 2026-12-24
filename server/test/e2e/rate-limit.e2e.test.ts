import { afterAll, beforeAll, expect, it } from "vitest";
import { call, register, startApp, stopApp } from "./helpers";

beforeAll(() => startApp());
afterAll(stopApp);

it("blocks password guessing with a readable JSON message", async () => {
  const statuses: number[] = [];
  let last: any;
  for (let i = 0; i < 12; i++) {
    last = await call("POST", "/auth/login", { body: { email: "victim@example.com", password: "guess" } });
    statuses.push(last.status);
  }
  expect(statuses[0]).toBe(401);
  expect(statuses.at(-1)).toBe(429);
  expect(last.body.message).toMatch(/try again/i);
});

it("limits reset emails and AI calls, but never the payment webhook", async () => {
  let r: any;
  for (let i = 0; i < 6; i++) r = await call("POST", "/auth/forgot-password", { body: { email: "x@example.com" } });
  expect(r.status).toBe(429);

  const acc = await register("AI user");
  for (let i = 0; i < 21; i++) r = await call("POST", "/billing/ai/generate", { token: acc.token, body: { prompt: "hello there" } });
  expect(r.status).toBe(429);

  const hooks = await Promise.all(Array.from({ length: 400 }, () => call("POST", "/payments/webhook", { body: {} })));
  expect(hooks.every((h) => h.status === 401)).toBe(true);
});
