import { VITE_API_URL } from "../constants/http";

const reported = new Set<string>();

/** Tells the API about a crash in the browser, once per distinct message.
 *  Never throws: reporting a crash must not cause another. */
export function reportError(error: unknown): void {
  const { message, stack } = error instanceof Error ? error : new Error(String(error));
  if (reported.has(message)) return;
  reported.add(message);
  // A public invoice's token is its password, so leave it out.
  const page = window.location.pathname.replace(/^\/invoice\/.+/, "/invoice/[token]");
  fetch(`${VITE_API_URL}/client-errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: message.slice(0, 500), stack: stack?.replace(/\/invoice\/[\w-]+/g, "/invoice/[token]").slice(0, 4000), page: page.slice(0, 200) }),
    keepalive: true,
  }).catch(() => {});
}

export function registerErrorReporting(): void {
  window.addEventListener("error", (e) => { if (e.error) reportError(e.error); });
  window.addEventListener("unhandledrejection", (e) => {
    // Failed API calls are already in the server's own logs.
    if (!(e.reason as { isAxiosError?: boolean })?.isAxiosError) reportError(e.reason);
  });
}
