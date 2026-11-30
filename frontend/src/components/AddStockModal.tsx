import { useEffect, useState } from "react";
import { Plus, Search, X, Check } from "lucide-react";
import { api } from "../api/client";
import type { SearchResult } from "../types/stock";

interface Props {
  open: boolean;
  existingSymbols: Set<string>;
  onClose: () => void;
  onAdded: (symbol: string) => void;
}

export function AddStockModal({ open, existingSymbols, onClose, onAdded }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [addingSym, setAddingSym] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const list = await api.searchStocks(query);
        setResults(list);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }, query ? 260 : 0);

    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const handleAdd = async (item: SearchResult) => {
    setAddingSym(item.symbol);
    try {
      await api.addWatchlist(item.symbol, item.name);
      onAdded(item.symbol);
    } finally {
      setAddingSym(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-800 bg-[#111827] p-4 pb-8 sm:pb-5 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-white">新增美股自選</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="輸入代碼或公司名（例如 NVDA、TSM、VOO）"
            autoFocus
            className="w-full rounded-xl border border-slate-700 bg-slate-900/90 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="text-[11px] font-medium text-slate-400 mb-2">
          {query ? "搜尋結果" : "熱門美股 / ETF"}
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
          {loading && (
            <div className="py-8 text-center text-xs text-slate-400">搜尋中...</div>
          )}
          {!loading &&
            results.map((item) => {
              const exists = existingSymbols.has(item.symbol);
              return (
                <div
                  key={item.symbol}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">{item.symbol}</span>
                      {item.exchange && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {item.exchange}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-slate-400">{item.name}</div>
                  </div>
                  <button
                    type="button"
                    disabled={exists || addingSym === item.symbol}
                    onClick={() => handleAdd(item)}
                    className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 transition ${
                      exists
                        ? "bg-slate-800 text-emerald-400"
                        : "bg-sky-500 text-slate-950 active:scale-95"
                    }`}
                  >
                    {exists ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> 已加入
                      </>
                    ) : addingSym === item.symbol ? (
                      "加入中..."
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> 加入
                      </>
                    )}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
