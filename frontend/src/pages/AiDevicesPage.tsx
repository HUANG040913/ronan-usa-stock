import { useCallback, useEffect, useMemo, useState } from "react";
import { Cpu, Flame, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import type { AiDevicesResponse, ColorScheme } from "../types/stock";
import { formatPrice, formatSigned, trendClass } from "../utils/format";

interface Props {
  scheme: ColorScheme;
  onSelectSymbol: (symbol: string) => void;
}

type SortKey = "default" | "mom1m" | "day" | "vol" | "rsi";

const CATEGORY_TABS = [
  { key: "all", label: "全部賽道" },
  { key: "wearables", label: "👓 AI 眼鏡/穿戴" },
  { key: "edge_ai", label: "💻 AI PC/邊緣晶片" },
  { key: "robotics", label: "🤖 人形機器人" },
  { key: "auto_voice", label: "🎙️ 車載/語音感測" },
] as const;

export function AiDevicesPage({ scheme, onSelectSymbol }: Props) {
  const [data, setData] = useState<AiDevicesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [category, setCategory] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("default");

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.getAiDevices(force);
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

  const items = useMemo(() => {
    const raw = (data?.items ?? []).filter(
      (i) => category === "all" || i.category === category
    );
    if (sortBy === "default") return raw;
    return [...raw].sort((a, b) => {
      if (sortBy === "mom1m") {
        return (b.change_1m_pct ?? -999) - (a.change_1m_pct ?? -999);
      }
      if (sortBy === "day") {
        return (b.change_percent ?? -999) - (a.change_percent ?? -999);
      }
      if (sortBy === "vol") {
        return (b.vol_ratio ?? -1) - (a.vol_ratio ?? -1);
      }
      return (a.rsi14 ?? 999) - (b.rsi14 ?? 999);
    });
  }, [data, category, sortBy]);

  const surgeCount = useMemo(
    () => (data?.items ?? []).filter((i) => i.is_volume_surge).length,
    [data]
  );

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <div className="flex items-center gap-1.5">
            <Cpu className="h-5 w-5 text-sky-400" />
            <h1 className="text-xl font-extrabold text-white">探索 AI 新裝置</h1>
          </div>
          <p className="text-xs text-slate-400">
            四大硬體賽道 · 共 {data?.items.length ?? 0} 檔
            {surgeCount > 0 ? ` · ${surgeCount} 檔資金爆量` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 active:scale-95"
          aria-label="重新整理 AI 新裝置行情"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin text-sky-400" : ""}`}
          />
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CATEGORY_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setCategory(t.key)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              category === t.key
                ? "border-sky-500 bg-sky-500 text-slate-950"
                : "border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sort Selector */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400">排序方式</span>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(
            [
              ["default", "賽道預設"],
              ["mom1m", "1M 動能"],
              ["day", "今日漲跌"],
              ["vol", "量比異動"],
              ["rsi", "RSI 低→高"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSortBy(k)}
              className={`shrink-0 rounded-lg px-2 py-1 font-semibold transition ${
                sortBy === k
                  ? "bg-slate-700 text-sky-300"
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Cards */}
      {loading && !data ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-[#111827]"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={`${item.category}-${item.symbol}`}
              onClick={() => onSelectSymbol(item.symbol)}
              className={`rounded-2xl border bg-[#111827] p-3.5 cursor-pointer active:scale-[0.99] transition ${
                item.is_volume_surge
                  ? "border-amber-500/40"
                  : "border-slate-800/80 hover:border-slate-700"
              }`}
            >
              {/* Header Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-base font-extrabold text-white">
                      {item.symbol}
                    </span>
                    <span className="text-xs text-slate-400 truncate max-w-[140px]">
                      {item.name}
                    </span>
                    <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                      {item.category_label}
                    </span>
                    {item.is_volume_surge && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <Flame className="h-3 w-3" /> 資金異動
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-300">{item.role}</div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-bold text-white">
                    {formatPrice(item.price)}
                  </div>
                  <div
                    className={`text-[11px] font-bold ${trendClass(
                      item.change_percent,
                      scheme
                    )}`}
                  >
                    {formatSigned(item.change_percent, "%")}
                  </div>
                </div>
              </div>

              {/* Metrics Strip */}
              <div className="mt-2.5 grid grid-cols-4 gap-2 rounded-xl bg-slate-900/70 px-2.5 py-2 text-center text-[11px] tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">1M 動能</div>
                  <div
                    className={`font-bold ${trendClass(item.change_1m_pct, scheme)}`}
                  >
                    {formatSigned(item.change_1m_pct, "%")}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">MA50</div>
                  <div className="font-semibold text-slate-200">
                    {formatPrice(item.ma50)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">RSI(14)</div>
                  <div
                    className={`font-bold ${
                      item.rsi14 !== null && item.rsi14 <= 35
                        ? "text-emerald-400"
                        : item.rsi14 !== null && item.rsi14 >= 70
                        ? "text-rose-400"
                        : "text-slate-200"
                    }`}
                  >
                    {item.rsi14 !== null ? item.rsi14.toFixed(1) : "--"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">量比</div>
                  <div
                    className={`font-bold ${
                      item.vol_ratio !== null && item.vol_ratio >= 1.8
                        ? "text-amber-300"
                        : "text-slate-300"
                    }`}
                  >
                    {item.vol_ratio !== null ? `${item.vol_ratio.toFixed(2)}x` : "--"}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
