import { useState } from "react";
import { Plus, Trash2, Edit3, Check } from "lucide-react";
import type { ColorScheme, MarketStatus, StockQuote } from "../types/stock";
import { MarketStatusBar } from "../components/MarketStatusBar";
import { Sparkline } from "../components/Sparkline";
import { AddStockModal } from "../components/AddStockModal";
import { formatPrice, formatSigned, trendClass } from "../utils/format";

interface Props {
  items: StockQuote[];
  marketStatus: MarketStatus | null;
  loading: boolean;
  refreshing: boolean;
  scheme: ColorScheme;
  onRefresh: () => void;
  onSelectSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => Promise<void>;
  onStockAdded: () => void;
}

export function WatchlistPage({
  items,
  marketStatus,
  loading,
  refreshing,
  scheme,
  onRefresh,
  onSelectSymbol,
  onRemoveSymbol,
  onStockAdded,
}: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const existingSymbols = new Set(items.map((i) => i.symbol));

  return (
    <div className="space-y-3 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">美股自選</h1>
          <p className="text-xs text-slate-400">
            共 {items.length} 檔 · 點擊個股看 K 線與基本面
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            className={`flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              editMode
                ? "border-sky-500 bg-sky-500/15 text-sky-300"
                : "border-slate-800 bg-[#111827] text-slate-300"
            }`}
          >
            {editMode ? (
              <>
                <Check className="h-3.5 w-3.5" /> 完成
              </>
            ) : (
              <>
                <Edit3 className="h-3.5 w-3.5" /> 管理
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 active:scale-95 transition"
          >
            <Plus className="h-4 w-4" /> 新增
          </button>
        </div>
      </div>

      {/* Market status */}
      <MarketStatusBar
        status={marketStatus}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />

      {/* Watchlist cards */}
      {loading && items.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-[74px] animate-pulse rounded-2xl border border-slate-800/70 bg-[#111827]/70"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#111827]/50 py-14 text-center">
          <p className="text-sm text-slate-400 mb-3">自選股清單還是空的</p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            加入第一檔美股
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const hasExt =
              item.extended_price !== null && item.extended_session !== null;
            return (
              <div
                key={item.symbol}
                onClick={() => !editMode && onSelectSymbol(item.symbol)}
                className={`rounded-2xl border border-slate-800/80 bg-[#111827] px-3.5 py-3 transition ${
                  editMode ? "" : "active:scale-[0.99] cursor-pointer hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  {/* Left: Symbol & Name */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {editMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveSymbol(item.symbol);
                        }}
                        aria-label={`移除 ${item.symbol}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/15 text-rose-400 shrink-0 active:scale-90"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base font-bold tracking-tight text-white">
                          {item.symbol}
                        </span>
                      </div>
                      <div className="truncate text-xs text-slate-400 max-w-[135px] sm:max-w-[190px]">
                        {item.name}
                      </div>
                    </div>
                  </div>

                  {/* Middle: Mini Sparkline */}
                  {!editMode && (
                    <Sparkline
                      points={item.sparkline}
                      change={item.change}
                      scheme={scheme}
                    />
                  )}

                  {/* Right: Price & % Badge */}
                  <div className="text-right shrink-0 min-w-[84px]">
                    <div className="text-[15px] font-bold text-white tabular-nums">
                      {formatPrice(item.price)}
                    </div>
                    <div
                      className={`mt-0.5 inline-block rounded-lg border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${trendClass(
                        item.change_percent,
                        scheme,
                        true
                      )}`}
                    >
                      {formatSigned(item.change_percent, "%")}
                    </div>
                  </div>
                </div>

                {/* Pre/Post-market strip */}
                {hasExt && (
                  <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-1.5 text-[11px] tabular-nums">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.extended_session === "PRE"
                            ? "bg-amber-400"
                            : "bg-sky-400"
                        }`}
                      />
                      {item.extended_session === "PRE" ? "盤前" : "盤後"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-200">
                        {formatPrice(item.extended_price)}
                      </span>
                      <span className={trendClass(item.extended_change_percent, scheme)}>
                        {formatSigned(item.extended_change)} (
                        {formatSigned(item.extended_change_percent, "%")})
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AddStockModal
        open={showAdd}
        existingSymbols={existingSymbols}
        onClose={() => setShowAdd(false)}
        onAdded={() => onStockAdded()}
      />
    </div>
  );
}
