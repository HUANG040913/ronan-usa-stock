import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BellPlus,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import type {
  ChartRange,
  ColorScheme,
  PriceAlert,
  StockBuySignal,
  StockChartResponse,
  StockFundamentals,
  StockQuote,
} from "../types/stock";
import { StockChart } from "../components/StockChart";
import { CreateAlertModal } from "../components/CreateAlertModal";
import {
  alertConditionLabel,
  formatLargeNumber,
  formatPercentRatio,
  formatPrice,
  formatSigned,
  trendClass,
} from "../utils/format";

interface Props {
  symbol: string;
  initialQuote?: StockQuote;
  inWatchlist: boolean;
  scheme: ColorScheme;
  onBack: () => void;
  onToggleWatchlist: (symbol: string, name: string, currentlyIn: boolean) => Promise<void>;
}

export function StockDetailPage({
  symbol,
  initialQuote,
  inWatchlist,
  scheme,
  onBack,
  onToggleWatchlist,
}: Props) {
  const [quote, setQuote] = useState<StockQuote | null>(initialQuote ?? null);
  const [range, setRange] = useState<ChartRange>("3M");
  const [chart, setChart] = useState<StockChartResponse | null>(null);
  const [chartLoading, setChartLoading] = useState(true);
  const [fundamentals, setFundamentals] = useState<StockFundamentals | null>(null);
  const [buySignal, setBuySignal] = useState<StockBuySignal | null>(null);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);

  const loadQuoteAndAlerts = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      try {
        const [q, a] = await Promise.all([
          api.getQuote(symbol, force),
          api.listAlerts(symbol),
        ]);
        setQuote(q);
        setAlerts(a);
      } catch {
        // ignore
      } finally {
        setRefreshing(false);
      }
    },
    [symbol]
  );

  useEffect(() => {
    loadQuoteAndAlerts(false);
    api
      .getFundamentals(symbol)
      .then(setFundamentals)
      .catch(() => {});
    api
      .getBuySignal(symbol)
      .then(setBuySignal)
      .catch(() => {});
  }, [symbol, loadQuoteAndAlerts]);

  useEffect(() => {
    let active = true;
    setChartLoading(true);
    api
      .getChart(symbol, range)
      .then((res) => {
        if (active) setChart(res);
      })
      .catch(() => {
        if (active) setChart(null);
      })
      .finally(() => {
        if (active) setChartLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, range]);

  const high52 = fundamentals?.fifty_two_week_high;
  const low52 = fundamentals?.fifty_two_week_low;
  const curPrice = quote?.price;
  const pos52 =
    high52 && low52 && curPrice && high52 > low52
      ? Math.max(0, Math.min(100, ((curPrice - low52) / (high52 - low52)) * 100))
      : null;

  const maxRev = Math.max(
    1,
    ...(fundamentals?.quarterly_financials.map((q) => Math.abs(q.revenue ?? 0)) ?? [1])
  );

  return (
    <div className="space-y-4 pb-10">
      {/* Top sticky bar */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 rounded-xl bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" /> 返回
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadQuoteAndAlerts(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/80 text-slate-300 active:scale-95"
            aria-label="重新整理"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-sky-400" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowAlertModal(true)}
            className="flex items-center gap-1 rounded-xl bg-sky-500/15 border border-sky-500/30 px-3 py-2 text-xs font-semibold text-sky-300 active:scale-95"
          >
            <BellPlus className="h-4 w-4" /> 到價提醒
          </button>
          <button
            type="button"
            onClick={() =>
              onToggleWatchlist(symbol, quote?.name || symbol, inWatchlist)
            }
            className={`flex h-9 w-9 items-center justify-center rounded-xl border active:scale-95 ${
              inWatchlist
                ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                : "border-slate-800 bg-slate-800/80 text-slate-400"
            }`}
            aria-label="加入或移除自選"
          >
            <Star className={`h-4 w-4 ${inWatchlist ? "fill-amber-400" : ""}`} />
          </button>
        </div>
      </div>

      {/* Price Header */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                {symbol}
              </h1>
              {fundamentals?.sector && (
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400 truncate max-w-[140px]">
                  {fundamentals.sector}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-400 mt-0.5">
              {quote?.name || fundamentals?.name || symbol}
            </p>
          </div>
          {fundamentals?.next_earnings_date && (
            <div className="rounded-lg bg-indigo-500/15 border border-indigo-500/30 px-2 py-1 text-right shrink-0">
              <div className="text-[10px] text-indigo-300">下次財報</div>
              <div className="text-xs font-bold text-indigo-200 tabular-nums">
                {fundamentals.next_earnings_date}
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-baseline gap-3 tabular-nums">
          <span className="text-3xl font-extrabold text-white">
            {formatPrice(quote?.price)}
          </span>
          <span className={`text-sm font-bold ${trendClass(quote?.change, scheme)}`}>
            {formatSigned(quote?.change)} ({formatSigned(quote?.change_percent, "%")})
          </span>
        </div>

        {quote?.extended_price !== null &&
          quote?.extended_price !== undefined &&
          quote?.extended_session && (
            <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-900/80 px-3 py-2 text-xs tabular-nums">
              <span className="font-semibold text-slate-300">
                {quote.extended_session === "PRE" ? "盤前報價" : "盤後報價"}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">
                  {formatPrice(quote.extended_price)}
                </span>
                <span className={trendClass(quote.extended_change_percent, scheme)}>
                  {formatSigned(quote.extended_change)} (
                  {formatSigned(quote.extended_change_percent, "%")})
                </span>
              </div>
            </div>
          )}
      </div>

      {/* K-Line Chart + Technical Indicators */}
      <StockChart
        chartData={chart}
        loading={chartLoading}
        range={range}
        onRangeChange={setRange}
        scheme={scheme}
      />

      {/* Buy-Point Checklist Card */}
      {buySignal && buySignal.checks.length > 0 && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            buySignal.signal === "PULLBACK"
              ? "border-emerald-500/40 bg-emerald-950/20"
              : buySignal.signal === "OVERSOLD"
              ? "border-sky-500/40 bg-sky-950/20"
              : buySignal.signal === "OVERSOLD_WEAK"
              ? "border-amber-500/40 bg-amber-950/20"
              : "border-slate-800/80 bg-[#111827]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-400 shrink-0" />
              <h2 className="text-sm font-bold text-white">買點健檢清單</h2>
              <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                {buySignal.profile_label}
              </span>
            </div>

            {buySignal.signal !== "NONE" ? (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${
                  buySignal.signal === "PULLBACK"
                    ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                    : buySignal.signal === "OVERSOLD"
                    ? "border-sky-500/40 bg-sky-500/20 text-sky-300"
                    : "border-amber-500/40 bg-amber-500/20 text-amber-300"
                }`}
              >
                {buySignal.signal === "PULLBACK"
                  ? "🟢 "
                  : buySignal.signal === "OVERSOLD"
                  ? "🔵 "
                  : "⚠️ "}
                {buySignal.signal_label}
              </span>
            ) : (
              <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                觀望中
              </span>
            )}
          </div>

          <p className="rounded-xl bg-slate-900/75 px-3 py-2 text-xs text-slate-200 leading-relaxed">
            {buySignal.summary}
          </p>

          <div className="space-y-2">
            {buySignal.checks.map((c) => (
              <div
                key={c.label}
                className="flex items-start gap-2.5 rounded-xl border border-slate-800/70 bg-slate-900/60 px-3 py-2"
              >
                {c.severity === "pass" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : c.severity === "warn" ? (
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 text-xs">
                  <div className="font-semibold text-slate-200">{c.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {c.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 52-Week Range Bar */}
      {pos52 !== null && (
        <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>52 週區間</span>
            <span className="tabular-nums text-slate-300">
              {formatPrice(low52)} — {formatPrice(high52)}
            </span>
          </div>
          <div className="relative h-2 rounded-full bg-slate-800">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-500 to-indigo-400"
              style={{ width: `${pos52}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-400 shadow"
              style={{ left: `${pos52}%` }}
            />
          </div>
        </div>
      )}

      {/* Key Fundamentals Grid */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
        <h2 className="text-sm font-bold text-white mb-3">關鍵基本面指標</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          {[
            ["市值", formatLargeNumber(fundamentals?.market_cap ?? quote?.market_cap)],
            ["本益比 (P/E)", fundamentals?.trailing_pe?.toFixed(2) ?? "--"],
            ["預估 P/E", fundamentals?.forward_pe?.toFixed(2) ?? "--"],
            ["EPS (TTM)", formatPrice(fundamentals?.eps_ttm)],
            ["預估 EPS", formatPrice(fundamentals?.forward_eps)],
            ["股價淨值比 P/B", fundamentals?.price_to_book?.toFixed(2) ?? "--"],
            ["殖利率", formatPercentRatio(fundamentals?.dividend_yield)],
            ["淨利率", formatPercentRatio(fundamentals?.profit_margins)],
            ["營收成長 YoY", formatPercentRatio(fundamentals?.revenue_growth)],
            ["Beta 波動率", fundamentals?.beta?.toFixed(2) ?? "--"],
            ["今日高/低", `${formatPrice(quote?.day_high, "")} / ${formatPrice(quote?.day_low, "")}`],
            ["成交量", formatLargeNumber(quote?.volume)],
          ].map(([label, val]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-800/70 bg-slate-900/60 p-2.5"
            >
              <div className="text-[11px] text-slate-400">{label}</div>
              <div className="mt-0.5 text-sm font-bold text-slate-100 tabular-nums">
                {val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quarterly Revenue & Net Income */}
      {fundamentals && fundamentals.quarterly_financials.length > 0 && (
        <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white">近 4 季營收與淨利</h2>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-sky-400" /> 營收
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-emerald-400" /> 淨利
              </span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 items-end h-36 pt-2">
            {fundamentals.quarterly_financials.map((q) => {
              const revH = q.revenue ? Math.max(8, (Math.abs(q.revenue) / maxRev) * 100) : 0;
              const niH = q.net_income
                ? Math.max(6, (Math.abs(q.net_income) / maxRev) * 100)
                : 0;
              return (
                <div key={q.period} className="flex flex-col items-center h-full justify-end">
                  <div className="flex items-end gap-1.5 h-24 w-full justify-center">
                    <div
                      className="w-4 rounded-t bg-sky-500/85"
                      style={{ height: `${revH}%` }}
                      title={`營收 ${formatLargeNumber(q.revenue)}`}
                    />
                    <div
                      className={`w-4 rounded-t ${
                        (q.net_income ?? 0) >= 0 ? "bg-emerald-500/85" : "bg-rose-500/85"
                      }`}
                      style={{ height: `${niH}%` }}
                      title={`淨利 ${formatLargeNumber(q.net_income)}`}
                    />
                  </div>
                  <div className="mt-1.5 text-[10px] font-semibold text-slate-300 tabular-nums">
                    {formatLargeNumber(q.revenue)}
                  </div>
                  <div className="text-[10px] text-slate-500">{q.period}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Earnings History (Beat / Miss) */}
      {fundamentals && fundamentals.earnings_history.length > 0 && (
        <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
          <h2 className="text-sm font-bold text-white mb-3">近期財報 EPS 表現</h2>
          <div className="space-y-2">
            {fundamentals.earnings_history.map((e) => {
              const beat = (e.surprise_pct ?? 0) >= 0;
              return (
                <div
                  key={e.date}
                  className="flex items-center justify-between rounded-xl bg-slate-900/70 px-3 py-2 text-xs tabular-nums"
                >
                  <span className="text-slate-300 font-medium">{e.date}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">
                      預期 {formatPrice(e.eps_estimate)}
                    </span>
                    <span className="font-bold text-white">
                      實際 {formatPrice(e.eps_actual)}
                    </span>
                    {e.surprise_pct !== null && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          beat
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {beat ? "Beat" : "Miss"} {formatSigned(e.surprise_pct, "%")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Alerts for this stock */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-white">{symbol} 到價提醒</h2>
          <button
            type="button"
            onClick={() => setShowAlertModal(true)}
            className="text-xs font-semibold text-sky-400"
          >
            + 新增規則
          </button>
        </div>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500">尚未對此股票設定到價提醒</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5"
              >
                <div>
                  <div className="text-xs font-bold text-white tabular-nums">
                    {alertConditionLabel(a.condition, a.target_value)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {a.include_extended ? "含盤前盤後" : "僅盤中"} ·{" "}
                    {a.repeat_mode === "once" ? "單次" : "每日"}
                    {a.note ? ` · ${a.note}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateAlert(a.id, { is_active: !a.is_active });
                      loadQuoteAndAlerts(false);
                    }}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      a.is_active
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-slate-800 text-slate-500"
                    }`}
                  >
                    {a.is_active ? "監控中" : "已暫停"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteAlert(a.id);
                      loadQuoteAndAlerts(false);
                    }}
                    className="p-1 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CreateAlertModal
        open={showAlertModal}
        defaultSymbol={symbol}
        currentPrice={quote?.extended_price ?? quote?.price}
        onClose={() => setShowAlertModal(false)}
        onCreated={() => loadQuoteAndAlerts(false)}
      />
    </div>
  );
}
