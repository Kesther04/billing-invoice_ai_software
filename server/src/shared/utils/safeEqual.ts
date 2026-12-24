// server/src/shared/utils/safeEqual.ts
import { createHash, timingSafeEqual } from "node:crypto";

/** Compares a secret without revealing, through timing, how much matched. */
export function safeEqual(given: string | undefined, expected: string): boolean {
  if (!given) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(given), digest(expected));
}
