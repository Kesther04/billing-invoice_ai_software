// server/src/shared/utils/query.ts

/** Reads a whole number from a query string, falling back when it's missing
 *  or nonsense and capping it so ?limit=999999 can't load the whole table. */
export function positiveInt(value: unknown, fallback: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}
