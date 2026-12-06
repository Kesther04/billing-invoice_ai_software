interface Props {
  message: string;
  dark?: boolean;
  onRetry?: () => void;
  className?: string;
}

export default function ErrorBanner({ message, dark = false, onRetry, className = "" }: Props) {
  return (
    <div
      role="alert"
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        dark
          ? "bg-red-950/30 border-red-900/60 text-red-300"
          : "bg-red-50 border-red-200 text-red-700"
      } ${className}`}
    >
      <span className="flex items-center gap-2">
        <span aria-hidden>⚠</span>
        {message}
      </span>
      {onRetry && (
        <button
          onClick={onRetry}
          className={`shrink-0 text-xs font-semibold underline underline-offset-2 ${
            dark ? "text-red-200 hover:text-white" : "text-red-800 hover:text-red-900"
          }`}
        >
          Retry
        </button>
      )}
    </div>
  );
}