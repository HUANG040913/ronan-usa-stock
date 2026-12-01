import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import { api } from "../api/client";
import type {
  BuySignalType,
  ColorScheme,
  MarketStatus,
  ScreenerStockItem,
  StockQuote,
} from "../types/stock";
import { MarketStatusBar } from "../components/MarketStatusBar";
import { WatchlistPage } from "./WatchlistPage";
import { formatPrice, formatSigned, trendClass } from "../utils/format";

type SubTab = "tech50" | "semi30" | "watchlist";
type SortField = "rank" | "symbol" | "price" | "ma50" | "rsi";
type QuickFilter = "all" | "buy_only" | "oversold" | "above_ma50" | "below_ma50";

interface Props {
  watchlist: StockQuote[];
  marketStatus: MarketStatus | null;
  loadingWatchlist: boolean;
  refreshingWatchlist: boolean;
  scheme: ColorScheme;
  onRefreshWatchlist: () => void;
  onSelectSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => Promise<void>;
  onStockAdded: () => void;
}

export function MarketPage({
  watchlist,
  marketStatus,
  loadingWatchlist,
  refreshingWatchlist,
  scheme,
  onRefreshWatchlist,
  onSelectSymbol,
  onRemoveSymbol,
  onStockAdded,
}: Props) {
  const [subTab, setSubTab] = useState<SubTab>("tech50");
  const [techItems, setTechItems] = useState<ScreenerStockItem[]>([]);
  const [semiItems, setSemiItems] = useState<ScreenerStockItem[]>([]);
  const [screenerStatus, setScreenerStatus] = useState<MarketStatus | null>(null);
  const [loadingScreener, setLoadingScreener] = useState(false);
  const [refreshingScreener, setRefreshingScreener] = useState(false);

  const [query, setQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [sortField, setSortField] = useState<SortField>("rank");
  const [sortAsc, setSortAsc] = useState(true);

  const loadScreener = useCallback(async (key: "tech50" | "semi30", force = false) => {
    if (force) setRefreshingScreener(true);
    else setLoadingScreener(true);
    try {
      const data =
        key === "tech50" ? await api.getTech50(force) : await api.getSemi30(force);
      setScreenerStatus(data.market_status);
      if (key === "tech50") setTechItems(data.items);
      else setSemiItems(data.items);
    } catch {
      // ignore
    } finally {
      setLoadingScreener(false);
      setRefreshingScreener(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === "tech50" && techItems.length === 0) {
      loadScreener("tech50", false);
    } else if (subTab === "semi30" && semiItems.length === 0) {
      loadScreener("semi30", false);
    }
  }, [subTab, techItems.length, semiItems.length, loadScreener]);

  const activeItems = subTab === "tech50" ? techItems : semiItems;

  const buyCount = useMemo(
    () => activeItems.filter((i) => i.buy_signal && i.buy_signal !== "NONE").length,
    [activeItems]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toUpperCase();
    let list = activeItems.filter((item) => {
      if (q && !item.symbol.includes(q) && !item.name.toUpperCase().includes(q)) {
        return false;
      }
      if (quickFilter === "buy_only") {
        return item.buy_signal !== "NONE";
      }
      if (quickFilter === "oversold") {
        return item.rsi14 !== null && item.rsi14 <= 35;
      }
      if (quickFilter === "above_ma50") {
        return item.ma50_diff_pct !== null && item.ma50_diff_pct >= 0;
      }
      if (quickFilter === "below_ma50") {
        return item.ma50_diff_pct !== null && item.ma50_diff_pct < 0;
      }
      return true;
    });

    if (sortField !== "rank") {
      list = [...list].sort((a, b) => {
        let cmp = 0;
        if (sortField === "symbol") {
          cmp = a.symbol.localeCompare(b.symbol);
        } else if (sortField === "price") {
          cmp = (a.change_percent ?? -999) - (b.change_percent ?? -999);
        } else if (sortField === "ma50") {
          cmp = (a.ma50_diff_pct ?? -999) - (b.ma50_diff_pct ?? -999);
        } else if (sortField === "rsi") {
          cmp = (a.rsi14 ?? 999) - (b.rsi14 ?? 999);
        }
        return sortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [activeItems, query, quickFilter, sortField, sortAsc]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(field === "rsi" || field === "symbol");
    }
  };

  const rsiBadgeClass = (rsi: number | null) => {
    if (rsi === null) return "bg-slate-800 text-slate-500";
    if (rsi <= 30) return "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40";
    if (rsi <= 40) return "bg-sky-500/15 text-sky-300 border border-sky-500/30";
    if (rsi >= 70) return "bg-rose-500/20 text-rose-300 border border-rose-500/40";
    return "bg-slate-800/90 text-slate-200 border border-slate-700/60";
  };

  const buyBadgeStyle = (sig: BuySignalType) => {
    if (sig === "PULLBACK") {
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
    }
    if (sig === "OVERSOLD") {
      return "bg-sky-500/15 text-sky-300 border-sky-500/40";
    }
    if (sig === "OVERSOLD_WEAK") {
      return "bg-amber-500/15 text-amber-300 border-amber-500/40";
    }
    return "";
  };

  return (
    <div className="space-y-3 pb-6">
      {/* Segmented Switcher */}
      <div className="grid grid-cols-3 rounded-2xl border border-slate-800 bg-[#111827] p-1">
        {(
          [
            ["tech50", "科技前 50"],
            ["semi30", "半導體前 30"],
            ["watchlist", `自選 (${watchlist.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              subTab === key
                ? "bg-sky-500 text-slate-950 shadow"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "watchlist" ? (
        <WatchlistPage
          items={watchlist}
          marketStatus={marketStatus}
          loading={loadingWatchlist}
          refreshing={refreshingWatchlist}
          scheme={scheme}
          onRefresh={onRefreshWatchlist}
          onSelectSymbol={onSelectSymbol}
          onRemoveSymbol={onRemoveSymbol}
          onStockAdded={onStockAdded}
        />
      ) : (
        <>
          {/* Header & Market Status */}
          <div className="flex items-baseline justify-between pt-0.5">
            <div>
              <h1 className="text-xl font-bold text-white">
                {subTab === "tech50" ? "美股前 50 科技股" : "半導體前 30 成分股"}
              </h1>
              <p className="text-[11px] text-slate-400">
                點表頭可排序 · 點個股看完整 K 線與基本面
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-400 tabular-nums">
              顯示 {filteredItems.length} / {activeItems.length}
            </span>
          </div>

          <MarketStatusBar
            status={screenerStatus ?? marketStatus}
            refreshing={refreshingScreener}
            onRefresh={() => loadScreener(subTab, true)}
          />

          {/* Search + Quick Filter Pills */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="快速篩選代碼或名稱（如 NVDA、TSM）"
                className="w-full rounded-xl border border-slate-800 bg-[#111827] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() =>
                  setQuickFilter((prev) => (prev === "buy_only" ? "all" : "buy_only"))
                }
                className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                  quickFilter === "buy_only"
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow"
                    : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300/90"
                }`}
              >
                🎯 只看買點 ({buyCount})
              </button>
              {(
                [
                  ["all", "全部"],
                  ["oversold", "RSI ≤ 35"],
                  ["above_ma50", "站上 MA50"],
                  ["below_ma50", "跌破 MA50"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setQuickFilter(k)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                    quickFilter === k
                      ? "border-sky-500 bg-sky-500/15 text-sky-300"
                      : "border-slate-800 bg-[#111827] text-slate-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 4-Column Table: Ticker | Price | MA50 | RSI */}
          <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#111827]">
            {/* Sticky-like table header */}
            <div className="grid grid-cols-[1.25fr_1fr_1fr_0.75fr] items-center border-b border-slate-800 bg-slate-900/90 px-3 py-2.5 text-[11px] font-semibold text-slate-400">
              <button
                type="button"
                onClick={() => handleSort("symbol")}
                className="flex items-center gap-1 text-left hover:text-white"
              >
                Ticker
                <ArrowUpDown className="h-3 w-3 opacity-60" />
              </button>
              <button
                type="button"
                onClick={() => handleSort("price")}
                className="flex items-center justify-end gap-1 hover:text-white"
              >
                Price
                <ArrowUpDown className="h-3 w-3 opacity-60" />
              </button>
              <button
                type="button"
                onClick={() => handleSort("ma50")}
                className="flex items-center justify-end gap-1 hover:text-white"
              >
                MA50
                <ArrowUpDown className="h-3 w-3 opacity-60" />
              </button>
              <button
                type="button"
                onClick={() => handleSort("rsi")}
                className="flex items-center justify-end gap-1 hover:text-white"
              >
                RSI
                <ArrowUpDown className="h-3 w-3 opacity-60" />
              </button>
            </div>

            {loadingScreener && activeItems.length === 0 ? (
              <div className="divide-y divide-slate-800/70">
                {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className="h-14 animate-pulse bg-slate-900/30" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                沒有符合條件的股票
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {filteredItems.map((item) => (
                  <div
                    key={item.symbol}
                    onClick={() => onSelectSymbol(item.symbol)}
                    className="grid grid-cols-[1.25fr_1fr_1fr_0.75fr] items-center px-3 py-2.5 cursor-pointer active:bg-slate-800/70 hover:bg-slate-800/40 transition"
                  >
                    {/* Ticker + Buy Signal Badge */}
                    <div className="min-w-0 pr-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-white">
                          {item.symbol}
                        </span>
                        {item.buy_signal && item.buy_signal !== "NONE" && (
                          <span
                            className={`rounded border px-1 py-0.2 text-[9px] font-bold leading-tight ${buyBadgeStyle(
                              item.buy_signal
                            )}`}
                          >
                            {item.buy_signal === "PULLBACK"
                              ? "🟢 "
                              : item.buy_signal === "OVERSOLD"
                              ? "🔵 "
                              : "⚠️ "}
                            {item.buy_signal_label}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {item.name}
                      </div>
                    </div>

                    {/* Price + Daily % */}
                    <div className="text-right tabular-nums">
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

                    {/* MA50 + Diff % */}
                    <div className="text-right tabular-nums">
                      <div className="text-xs font-semibold text-slate-200">
                        {formatPrice(item.ma50)}
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          item.ma50_diff_pct === null
                            ? "text-slate-500"
                            : item.ma50_diff_pct >= 0
                            ? "text-sky-400"
                            : "text-amber-400"
                        }`}
                      >
                        {item.ma50_diff_pct !== null
                          ? formatSigned(item.ma50_diff_pct, "%")
                          : "--"}
                      </div>
                    </div>

                    {/* RSI(14) */}
                    <div className="flex justify-end">
                      <span
                        className={`rounded-lg px-2 py-1 text-xs font-bold tabular-nums ${rsiBadgeClass(
                          item.rsi14
                        )}`}
                      >
                        {item.rsi14 !== null ? item.rsi14.toFixed(1) : "--"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
