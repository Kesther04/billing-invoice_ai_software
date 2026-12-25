import { useEffect, useRef, useState } from "react";
import { notificationService, type NotificationFeed } from "../api/notifications";

const POLL_MS = 30_000;

export interface Notifications {
  feed: NotificationFeed | null;
  failed: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
}

/** The signed-in user's notifications, checked every 30 seconds while the tab
 *  is visible. Opening the list marks what it shows as seen. */
export function useNotifications(enabled: boolean): Notifications {
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  // Closing right after opening must not reload the old unread count.
  const marking = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    const load = async () => {
      try {
        await marking.current;
        const next = await notificationService.list();
        if (cancelled) return;
        setFailed(false);
        setFeed(open ? { ...next, unread: 0 } : next);
        if (open && next.unread > 0) {
          marking.current = notificationService.markSeen(next.items[0].createdAt).catch(() => {});
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    load();

    // While the list is open it stays put, so the "new" marks don't vanish mid-read.
    if (open) return () => { cancelled = true; };

    const loadIfVisible = () => { if (document.visibilityState === "visible") load(); };
    const timer = setInterval(loadIfVisible, POLL_MS);
    document.addEventListener("visibilitychange", loadIfVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", loadIfVisible);
    };
  }, [enabled, open]);

  return { feed, failed, open, setOpen };
}
