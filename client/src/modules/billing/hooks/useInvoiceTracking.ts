// client/src/modules/billing/hooks/useInvoiceTracking.ts
import { useEffect, useRef } from "react";
import { publicInvoiceService } from "../api";

/**
 * Fires once, on mount, telling the server the client just opened this
 * invoice. Fire-and-forget — a tracking failure must never block or
 * surface an error on the invoice page itself.
 */
export function useInvoiceTracking(token: string | undefined) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (!token || firedRef.current) return;
    firedRef.current = true;

    publicInvoiceService.trackView(token).catch((err) => {
      console.error("[useInvoiceTracking] failed to record view:", err);
    });
  }, [token]);
}