import { useCallback, useState } from "react";
import type { InvoiceBrand } from "../types";

const STORAGE_KEY = "traqbill:lastInvoiceBrand";

const FALLBACK_BRAND: InvoiceBrand = {
  logoUrl: undefined,
  color: "#10b981", // emerald-500 — matches the app's own accent by default
  template: "classic",
};

function readStoredBrand(): InvoiceBrand {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return FALLBACK_BRAND;
    return { ...FALLBACK_BRAND, ...JSON.parse(raw) };
  } catch {
    return FALLBACK_BRAND;
  }
}

/* Remembers the logo/color/template the user picked on their last
   invoice, so a new invoice starts branded instead of blank. This is
   a client-side convenience only — once a real "business profile"
   endpoint exists on the backend, swap this for that. */
export function useBrandSettings() {
  const [lastBrand, setLastBrandState] = useState<InvoiceBrand>(() => readStoredBrand());

  const rememberBrand = useCallback((brand: InvoiceBrand) => {
    setLastBrandState(brand);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(brand));
    } catch {
      // localStorage can fail (quota, private mode) — branding still works this session
    }
  }, []);

  return { lastBrand, rememberBrand };
}