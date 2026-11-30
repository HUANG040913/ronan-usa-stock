import { RefreshCw } from "lucide-react";
import type { MarketStatus } from "../types/stock";

interface Props {
  status: MarketStatus | null;
  refreshing: boolean;
  onRefresh: () => void;
}

export function MarketStatusBar({ status, refreshing, onRefresh }: Props) {
  const session = status?.session ?? "CLOSED";
  const dotColor =
    session === "REGULAR"
      ? "bg-emerald-400"
      : session === "PRE"
      ? "bg-amber-400"
      : session === "POST"
      ? "bg-sky-400"
      : "bg-slate-500";

  const pillBorder =
    session === "REGULAR"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
      : session === "PRE"
      ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
      : session === "POST"
      ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
      : "border-slate-700 bg-slate-800/70 text-slate-300";

  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-[#111827]/90 px-3.5 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold shrink-0 ${pillBorder}`}
        >
          <span
            className={`h-2 w-2 rounded-full ${dotColor} ${
              session !== "CLOSED" ? "animate-pulse" : ""
            }`}
          />
          {status?.label_zh ?? "載入中"}
        </span>
        <div className="truncate text-[11px] text-slate-400 tabular-nums">
          {status ? `${status.et_time} · ${status.taipei_time.slice(11)}` : "連線中..."}
        </div>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="立即重新整理報價"
        className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800/90 text-slate-300 active:scale-95 transition hover:bg-slate-700 disabled:opacity-50 shrink-0"
      >
        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-sky-400" : ""}`} />
      </button>
    </div>
  );
}
