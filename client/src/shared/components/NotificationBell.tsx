import { useEffect, useRef } from "react";
import { Bell } from "lucide-react";
import type { Notifications } from "../hooks/useNotifications";
import { t } from "../utils/themeClasses";
import NotificationList from "./NotificationList";

export function UnreadBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span aria-hidden className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold leading-none text-white">
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** The desktop bell. On a phone the list sits inside the profile menu. */
export default function NotificationBell({ dark, notifications }: { dark: boolean; notifications: Notifications }) {
  const { feed, open, setOpen } = notifications;
  const unread = feed?.unread ?? 0;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Hidden on a phone, where the profile menu decides when to close.
    if (!open || !root.current?.offsetParent) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        onClick={() => setOpen(!open)}
        aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        className={`relative rounded-xl p-2 transition-colors ${t.notifBtn(dark)}`}
      >
        <Bell className="h-4 w-4" />
        <UnreadBadge count={unread} />
      </button>
      {open && (
        <div
          role="region"
          aria-label="Notifications"
          className={`absolute right-0 top-full mt-2 max-h-[70vh] w-96 overflow-y-auto rounded-xl p-1.5 shadow-xl ring-1 ${t.card(dark)}`}
        >
          <h2 className={`px-3 pb-1 pt-2 text-sm font-semibold ${t.text(dark)}`}>Notifications</h2>
          <NotificationList dark={dark} notifications={notifications} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
