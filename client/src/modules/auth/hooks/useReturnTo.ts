import { useLocation } from "react-router-dom";

/** The page a visitor asked for before being sent to log in. It travels in
 *  router state, not the URL, so a crafted link can't redirect anyone. */
export function useReturnTo(): string {
  const state = useLocation().state as { from?: string } | null;
  return state?.from ?? "/dashboard";
}
