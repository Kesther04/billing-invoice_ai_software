import { Link } from "react-router-dom";
import { Banknote, Clock, Eye, FileText, MailX, type LucideIcon } from "lucide-react";
import type { AppNotification } from "../api/notifications";
import type { Notifications } from "../hooks/useNotifications";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDateTime, formatRelativeTime } from "../utils/formatDate";
import { t } from "../utils/themeClasses";

const ICON: Record<AppNotification["type"], LucideIcon> = {
  invoice_viewed: Eye,
  payment_received: Banknote,
  invoice_overdue: Clock,
  reminder_failed: MailX,
  draft_ready: FileText,
};

function describe(n: AppNotification): { title: string; detail?: string } {
  const money = (amount: number | null) => formatCurrency(amount ?? 0, n.currency, { maximumFractionDigits: 2 });
  switch (n.type) {
    case "invoice_viewed":
      return { title: `${n.clientName} opened ${n.invoiceNumber}` };
    case "payment_received":
      return n.balanceDue
        ? { title: `${n.clientName} paid part of ${n.invoiceNumber}`, detail: `${money(n.amount)} received, ${money(n.balanceDue)} left` }
        : { title: `${n.clientName} paid ${n.invoiceNumber} in full`, detail: `${money(n.amount)} received` };
    case "invoice_overdue":
      return { title: `${n.invoiceNumber} is overdue`, detail: `${n.clientName} had ${money(n.amount)} left to pay` };
    case "reminder_failed":
      return { title: `A reminder to ${n.clientName} couldn't be sent`, detail: `For ${n.invoiceNumber}. Check their email address.` };
    case "draft_ready":
      return { title: `${n.invoiceNumber} is ready to send`, detail: `Recurring invoice for ${n.clientName}, ${money(n.amount)}` };
  }
}

export default function NotificationList({ dark, notifications, onNavigate }: {
  dark: boolean; notifications: Notifications; onNavigate: () => void;
}) {
  const { feed, failed } = notifications;

  let message: string | null = null;
  if (failed) message = "Couldn't load your notifications. Close this and open it again to retry.";
  else if (!feed) message = "Loading…";
  else if (feed.items.length === 0) message = "Nothing yet. You'll hear about it here when a client opens or pays an invoice, or one goes overdue.";
  if (message) return <p role="status" className={`px-3 py-4 text-sm ${t.textMuted(dark)}`}>{message}</p>;

  return (
    <ul>
      {feed!.items.map((n) => {
        const Icon = ICON[n.type];
        const { title, detail } = describe(n);
        return (
          <li key={n.id}>
            <Link
              to={`/billing/invoices/${n.invoiceId}`}
              onClick={onNavigate}
              className={`flex items-start gap-3 rounded-lg px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                dark ? "hover:bg-white/10" : "hover:bg-slate-100"
              }`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${t.textMuted(dark)}`} />
              <span className="min-w-0 flex-1">
                <span className={`block break-words text-sm ${n.isNew ? "font-semibold" : "font-medium"} ${t.text(dark)}`}>{title}</span>
                {detail && <span className={`block break-words text-xs ${t.textSub(dark)}`}>{detail}</span>}
                <time dateTime={n.createdAt} title={formatDateTime(n.createdAt)} className={`mt-0.5 block text-xs ${t.textMuted(dark)}`}>
                  {formatRelativeTime(n.createdAt)}
                </time>
              </span>
              {n.isNew && <span role="img" aria-label="New" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.dot(dark)}`} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
