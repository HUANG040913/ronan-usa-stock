import { useEffect, useState } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import type { EarningsCalendarEvent } from "../types/stock";
import { formatPrice, formatSigned } from "../utils/format";

interface Props {
  onSelectSymbol: (symbol: string) => void;
}

export function EarningsPage({ onSelectSymbol }: Props) {
  const [events, setEvents] = useState<EarningsCalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getEarningsCalendar();
      setEvents(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const upcoming = events.filter((e) => e.is_upcoming);
  const recent = events.filter((e) => !e.is_upcoming);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold text-white">財報行事曆</h1>
          <p className="text-xs text-slate-400">追蹤自選股即將公布與近期財報</p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] border border-slate-800 text-slate-300"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-sky-400" : ""}`} />
        </button>
      </div>

      {loading && events.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-2xl bg-[#111827] border border-slate-800/70"
            />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              即將公布（未來 120 天）
            </h2>
            {upcoming.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 text-center text-xs text-slate-500">
                自選股目前無即將公布的財報日期
              </div>
            ) : (
              upcoming.map((e) => (
                <div
                  key={`up-${e.symbol}-${e.earnings_date}`}
                  onClick={() => onSelectSymbol(e.symbol)}
                  className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-[#111827] px-4 py-3 cursor-pointer active:scale-[0.99] transition"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{e.symbol}</span>
                      <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300 tabular-nums">
                        {e.days_until === 0
                          ? "今天"
                          : e.days_until && e.days_until > 0
                          ? `倒數 ${e.days_until} 天`
                          : ""}
                      </span>
                    </div>
                    <div className="truncate text-xs text-slate-400">{e.name}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-right shrink-0">
                    <CalendarDays className="h-4 w-4 text-slate-500" />
                    <span className="text-sm font-bold text-slate-200 tabular-nums">
                      {e.earnings_date}
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>

          {recent.length > 0 && (
            <section className="space-y-2 pt-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                近期已公布（近 35 天）
              </h2>
              {recent.map((e) => {
                const beat = (e.surprise_pct ?? 0) >= 0;
                return (
                  <div
                    key={`rec-${e.symbol}-${e.earnings_date}`}
                    onClick={() => onSelectSymbol(e.symbol)}
                    className="rounded-2xl border border-slate-800/80 bg-[#111827] px-4 py-3 cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{e.symbol}</span>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {e.earnings_date}
                        </span>
                      </div>
                      {e.surprise_pct !== null && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            beat
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-rose-500/15 text-rose-400"
                          }`}
                        >
                          {beat ? "Beat" : "Miss"} {formatSigned(e.surprise_pct, "%")}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400 tabular-nums">
                      <span className="truncate max-w-[160px]">{e.name}</span>
                      <span>
                        EPS 預期 {formatPrice(e.eps_estimate)} → 實際{" "}
                        <strong className="text-white">{formatPrice(e.eps_actual)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
