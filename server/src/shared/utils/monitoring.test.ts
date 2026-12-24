import { describe, expect, it, vi } from "vitest";

vi.mock("../../config/env", () => ({ env: { NODE_ENV: "test", LOG_LEVEL: "silent" } }));
import { shouldAlert } from "./monitoring";

describe("shouldAlert", () => {
  it("alerts once per error per ten minutes", () => {
    expect(shouldAlert("http:TypeError", 0)).toBe(true);
    expect(shouldAlert("http:TypeError", 60_000)).toBe(false);
    expect(shouldAlert("job:TypeError", 60_000)).toBe(true);
    expect(shouldAlert("http:TypeError", 601_000)).toBe(true);
  });
});
