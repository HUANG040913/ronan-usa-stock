import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Flame,
  Info,
  RefreshCw,
} from "lucide-react";
import { api } from "../api/client";
import type {
  ColorScheme,
  GammaSignalLevel,
  GammaStrikeResponse,
} from "../types/stock";
import { formatPrice, formatSigned, trendClass } from "../utils/format";

interface Props {
  scheme: ColorScheme;
  onSelectSymbol: (symbol: string) => void;
}

export function PlaybookPage({ scheme, onSelectSymbol }: Props) {
  const [data, setData] = useState<GammaStrikeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [signalFilter, setSignalFilter] = useState<GammaSignalLevel | "ALL">("ALL");
  const [showRules, setShowRules] = useState(false);

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.getGammaStrike(force);
      setData(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const items = (data?.items ?? []).filter(
    (item) => signalFilter === "ALL" || item.signal === signalFilter
  );

  const signalBadge = (sig: GammaSignalLevel) => {
    if (sig === "STRIKE") {
      return "border-rose-500/50 bg-rose-500/20 text-rose-300";
    }
    if (sig === "WATCH") {
      return "border-amber-500/40 bg-amber-500/15 text-amber-300";
    }
    return "border-slate-700 bg-slate-800 text-slate-400";
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <div className="flex items-center gap-1.5">
            <Crosshair className="h-5 w-5 text-rose-400" />
            <h1 className="text-xl font-extrabold text-white">我的玩法</h1>
          </div>
          <p className="text-xs text-slate-400">
            2.1 Gamma Strike Protocol · 前 10 大 3 倍槓桿買點雷達
          </p>
        </div>

        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 active:scale-95"
          aria-label="重新計算 Gamma Strike 訊號"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin text-sky-400" : ""}`}
          />
        </button>
      </div>

      {/* Protocol summary cards (clickable filters) */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            [
              "STRIKE",
              "STRIKE 擊發",
              data?.strike_count ?? 0,
              "border-rose-500/40 bg-rose-500/10 text-rose-300",
            ],
            [
              "WATCH",
              "準備區",
              data?.watch_count ?? 0,
              "border-amber-500/40 bg-amber-500/10 text-amber-300",
            ],
            [
              "WAIT",
              "觀望",
              data?.wait_count ?? 0,
              "border-slate-700 bg-[#111827] text-slate-300",
            ],
          ] as const
        ).map(([key, label, count, style]) => {
          const selected = signalFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() =>
                setSignalFilter((prev) => (prev === key ? "ALL" : key))
              }
              className={`rounded-2xl border p-3 text-left transition ${style} ${
                selected ? "ring-2 ring-sky-400" : "opacity-90"
              }`}
            >
              <div className="text-[11px] font-semibold">{label}</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums">
                {count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Strategy A + B Rules */}
      <div className="rounded-2xl border border-slate-800/90 bg-[#111827] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-300"
        >
          <span className="flex items-center gap-1.5">
            <Info className="h-4 w-4 text-sky-400" />
            Gamma Strike 策略 A + B 混合買點規則
          </span>
          {showRules ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {showRules && (
          <div className="border-t border-slate-800 px-3.5 py-3 text-xs text-slate-300 space-y-2 bg-slate-900/50">
            <div>
              <span className="font-bold text-rose-300">🔴 STRIKE 擊發（買點）：</span>
              <ul className="mt-1 list-disc pl-4 space-y-1 text-slate-400">
                <li>
                  <strong className="text-slate-200">策略 A（趨勢回測）</strong>：價格站穩{" "}
                  <code>MA200</code> 多頭結構，回測至 <code>MA50 +2%</code> 以內且{" "}
                  <code>RSI(14) ≤ 40</code>。
                </li>
                <li>
                  <strong className="text-slate-200">策略 B（超賣急殺）</strong>：
                  <code>RSI(14) ≤ 32</code> 且（20 日高點回撤 <code>≥ 15%</code> 或跌破布林下軌{" "}
                  <code>2σ</code>）；若 <code>RSI ≤ 28</code> 且回撤 <code>≥ 20%</code>{" "}
                  觸發極端重擊。
                </li>
              </ul>
            </div>
            <div>
              <span className="font-bold text-amber-300">🟡 準備區：</span>
              <span className="text-slate-400">
                跌破 MA50 且 RSI &lt; 48，或回撤 ≥ 10% 且 RSI ≤ 42，納入重點盯盤。
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-300">⚪ 觀望：</span>
              <span className="text-slate-400">
                未滿足買點條件；若 RSI ≥ 70 提示短線過熱勿追高。
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Top 10 3x Leveraged ETF Cards */}
      {loading && !data ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-slate-800 bg-[#111827]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#111827] py-12 text-center text-xs text-slate-400">
          目前沒有處於此狀態的 3x ETF（點上方卡片可取消篩選）
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.symbol}
              onClick={() => onSelectSymbol(item.symbol)}
              className={`rounded-2xl border bg-[#111827] p-3.5 cursor-pointer active:scale-[0.99] transition ${
                item.signal === "STRIKE"
                  ? "border-rose-500/45 shadow-lg shadow-rose-950/30"
                  : item.signal === "WATCH"
                  ? "border-amber-500/30"
                  : "border-slate-800/80"
              }`}
            >
              {/* Top Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-base font-extrabold text-white">
                      {item.symbol}
                    </span>
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                      3x · {item.underlying}
                    </span>
                    <span className="text-xs text-slate-400 truncate">
                      {item.name}
                    </span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${signalBadge(
                    item.signal
                  )}`}
                >
                  {item.signal === "STRIKE" && <Flame className="h-3 w-3" />}
                  {item.signal_label}
                </span>
              </div>

              {/* 4 Key Metrics */}
              <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-slate-900/70 p-2.5 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">Price</div>
                  <div className="text-xs font-bold text-white">
                    {formatPrice(item.price)}
                  </div>
                  <div
                    className={`text-[10px] font-semibold ${trendClass(
                      item.change_percent,
                      scheme
                    )}`}
                  >
                    {formatSigned(item.change_percent, "%")}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">MA50</div>
                  <div className="text-xs font-bold text-slate-200">
                    {formatPrice(item.ma50)}
                  </div>
                  <div
                    className={`text-[10px] font-semibold ${
                      item.ma50_diff_pct !== null && item.ma50_diff_pct >= 0
                        ? "text-sky-400"
                        : "text-amber-400"
                    }`}
                  >
                    {formatSigned(item.ma50_diff_pct, "%")}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">RSI(14)</div>
                  <div
                    className={`text-sm font-extrabold mt-0.5 ${
                      item.rsi14 !== null && item.rsi14 <= 32
                        ? "text-emerald-400"
                        : item.rsi14 !== null && item.rsi14 >= 70
                        ? "text-rose-400"
                        : "text-white"
                    }`}
                  >
                    {item.rsi14 !== null ? item.rsi14.toFixed(1) : "--"}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-slate-500">20日回撤</div>
                  <div
                    className={`text-xs font-extrabold mt-0.5 ${
                      item.drawdown_20d_pct !== null && item.drawdown_20d_pct <= -15
                        ? "text-rose-400"
                        : item.drawdown_20d_pct !== null && item.drawdown_20d_pct <= -10
                        ? "text-amber-300"
                        : "text-slate-300"
                    }`}
                  >
                    {item.drawdown_20d_pct !== null
                      ? `${item.drawdown_20d_pct.toFixed(1)}%`
                      : "--"}
                  </div>
                </div>
              </div>

              {/* Trend / BB tags + Protocol reasoning */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-semibold text-slate-300">
                  {item.strategy_tag}
                </span>
                {item.above_ma200 !== null && (
                  <span
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      item.above_ma200
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {item.above_ma200 ? "MA200 之上 (多頭)" : "MA200 之下 (弱勢)"}
                  </span>
                )}
                {item.below_bb_lower && (
                  <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                    破布林下軌 {formatPrice(item.bb_lower)}
                  </span>
                )}
              </div>

              <div className="mt-2 rounded-xl bg-slate-950/60 px-3 py-2 text-[11px] leading-relaxed">
                <div className="text-slate-300">{item.reasons.join(" · ")}</div>
                <div className="mt-0.5 font-semibold text-sky-300">
                  → {item.suggested_action}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
