// client/src/modules/billing/components/InvoiceViewReceipt.tsx
import type { Invoice } from "../types";
import { formatDateTime, formatRelativeTime } from "../../../shared/utils/formatDate";

interface Props {
  invoice: Invoice;
  dark: boolean;
}

export default function InvoiceViewReceipt({ invoice, dark }: Props) {
  if (!invoice.sentAt) return null;

  const muted = dark ? "text-zinc-500" : "text-zinc-400";
  const card  = dark ? "bg-[#0f1117] border-zinc-800" : "bg-white border-zinc-200";

  return (
    <div className={`rounded-xl border p-4 text-sm flex flex-col gap-1.5 mb-5 ${card}`}>
      <div className="flex items-center justify-between">
        <span className={muted}>Sent</span>
        <span className={dark ? "text-zinc-300" : "text-zinc-700"}>{formatDateTime(invoice.sentAt)}</span>
      </div>
      <div className="flex items-center justify-between">
        <span className={muted}>Viewed by client</span>
        {invoice.viewedAt ? (
          <span className="text-emerald-500 font-medium" title={formatDateTime(invoice.viewedAt)}>
            ✓ {formatRelativeTime(invoice.viewedAt)}
          </span>
        ) : (
          <span className={muted}>Not yet opened</span>
        )}
      </div>
    </div>
  );
}