import { useEffect, useState } from "react";
import { BellPlus, X } from "lucide-react";
import { api } from "../api/client";
import type { AlertCondition, RepeatMode } from "../types/stock";

interface Props {
  open: boolean;
  defaultSymbol?: string;
  currentPrice?: number | null;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateAlertModal({
  open,
  defaultSymbol = "",
  currentPrice,
  onClose,
  onCreated,
}: Props) {
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [condition, setCondition] = useState<AlertCondition>("price_above");
  const [target, setTarget] = useState(
    currentPrice ? (currentPrice * 1.03).toFixed(2) : ""
  );
  const [includeExtended, setIncludeExtended] = useState(true);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("once");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSymbol(defaultSymbol);
    setCondition("price_above");
    setTarget(currentPrice ? (currentPrice * 1.03).toFixed(2) : "");
    setNote("");
    setError(null);
  }, [open, defaultSymbol, currentPrice]);

  if (!open) return null;

  const isPercent =
    condition === "change_pct_above" || condition === "change_pct_below";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = Number(target);
    if (!symbol.trim() || Number.isNaN(num)) {
      setError("請輸入正確的股票代碼與目標數值");
      return;
    }

    setSubmitting(true);
    try {
      await api.createAlert({
        symbol: symbol.trim().toUpperCase(),
        condition,
        target_value: num,
        include_extended: includeExtended,
        repeat_mode: repeatMode,
        note,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "建立提醒失敗");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-800 bg-[#111827] p-5 pb-8 sm:pb-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <BellPlus className="h-5 w-5 text-sky-400" />
            <h2 className="text-base font-bold text-white">新增到價推播提醒</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs text-slate-400 mb-1">股票代碼</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder="例如 NVDA"
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">觸發條件</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["price_above", "股價 ≥ 目標價"],
                  ["price_below", "股價 ≤ 目標價"],
                  ["change_pct_above", "當日漲幅 ≥ %"],
                  ["change_pct_below", "當日跌幅 ≤ %"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setCondition(key);
                    if (key === "change_pct_above") setTarget("5");
                    if (key === "change_pct_below") setTarget("-5");
                    if (key === "price_above" && currentPrice)
                      setTarget((currentPrice * 1.03).toFixed(2));
                    if (key === "price_below" && currentPrice)
                      setTarget((currentPrice * 0.97).toFixed(2));
                  }}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    condition === key
                      ? "border-sky-500 bg-sky-500/15 text-sky-300"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              目標數值 {isPercent ? "(%，跌幅請填負數如 -5)" : "(美元 USD)"}
              {currentPrice ? ` · 目前 $${currentPrice.toFixed(2)}` : ""}
            </label>
            <input
              type="number"
              step="any"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white tabular-nums focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-200">
                包含盤前 / 盤後報價
              </div>
              <div className="text-[11px] text-slate-400">
                盤前盤後觸及目標價也會立即推播
              </div>
            </div>
            <input
              type="checkbox"
              checked={includeExtended}
              onChange={(e) => setIncludeExtended(e.target.checked)}
              className="h-5 w-5 accent-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["once", "觸發一次即關閉"],
                ["daily", "每個交易日最多一次"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setRepeatMode(mode)}
                className={`rounded-xl border py-2 text-xs font-medium transition ${
                  repeatMode === mode
                    ? "border-sky-500 bg-sky-500/15 text-sky-300"
                    : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">備註（選填）</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：分批加碼點、停利目標"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 active:scale-[0.99] transition disabled:opacity-50"
          >
            {submitting ? "建立中..." : "儲存到價提醒"}
          </button>
        </form>
      </div>
    </div>
  );
}
