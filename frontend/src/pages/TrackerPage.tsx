import { useState } from "react";
import { AlertsPage } from "./AlertsPage";
import { EarningsPage } from "./EarningsPage";

interface Props {
  isPushSubscribed: boolean;
  onGoSettings: () => void;
  onSelectSymbol: (symbol: string) => void;
}

export function TrackerPage({
  isPushSubscribed,
  onGoSettings,
  onSelectSymbol,
}: Props) {
  const [sub, setSub] = useState<"alerts" | "earnings">("alerts");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 rounded-2xl border border-slate-800 bg-[#111827] p-1">
        <button
          type="button"
          onClick={() => setSub("alerts")}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            sub === "alerts"
              ? "bg-sky-500 text-slate-950 shadow"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          到價提醒
        </button>
        <button
          type="button"
          onClick={() => setSub("earnings")}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            sub === "earnings"
              ? "bg-sky-500 text-slate-950 shadow"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          財報日曆
        </button>
      </div>

      {sub === "alerts" ? (
        <AlertsPage
          isPushSubscribed={isPushSubscribed}
          onGoSettings={onGoSettings}
          onSelectSymbol={onSelectSymbol}
        />
      ) : (
        <EarningsPage onSelectSymbol={onSelectSymbol} />
      )}
    </div>
  );
}
