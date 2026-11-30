import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import type {
  CandlePoint,
  ChartRange,
  ColorScheme,
  StockChartResponse,
} from "../types/stock";
import { formatPrice, getTrendColors } from "../utils/format";

interface Props {
  chartData: StockChartResponse | null;
  loading: boolean;
  range: ChartRange;
  onRangeChange: (r: ChartRange) => void;
  scheme: ColorScheme;
}

type SubIndicator = "VOL" | "RSI" | "MACD";

const RANGES: ChartRange[] = ["1D", "5D", "1M", "3M", "6M", "1Y", "5Y"];

const MA_CONFIG = [
  { key: "ma5" as const, label: "MA5", color: "#f59e0b" },
  { key: "ma20" as const, label: "MA20", color: "#38bdf8" },
  { key: "ma60" as const, label: "MA60", color: "#a855f7" },
  { key: "ma200" as const, label: "MA200", color: "#ec4899" },
];

export function StockChart({
  chartData,
  loading,
  range,
  onRangeChange,
  scheme,
}: Props) {
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const subContainerRef = useRef<HTMLDivElement | null>(null);

  const [enabledMAs, setEnabledMAs] = useState<Record<string, boolean>>({
    ma5: true,
    ma20: true,
    ma60: true,
    ma200: false,
  });
  const [subIndicator, setSubIndicator] = useState<SubIndicator>("VOL");
  const [hoveredCandle, setHoveredCandle] = useState<CandlePoint | null>(null);

  const toggleMA = (key: string) => {
    setEnabledMAs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const mainEl = mainContainerRef.current;
    const subEl = subContainerRef.current;
    if (!mainEl || !subEl || !chartData || chartData.candles.length === 0) {
      return;
    }

    const colors = getTrendColors(scheme);
    const isIntraday = range === "1D" || range === "5D";

    const commonLayout = {
      background: { type: ColorType.Solid, color: "#0d1322" },
      textColor: "#94a3b8",
      fontSize: 11,
    };

    const commonGrid = {
      vertLines: { color: "rgba(30, 41, 59, 0.45)" },
      horzLines: { color: "rgba(30, 41, 59, 0.45)" },
    };

    const mainChart: IChartApi = createChart(mainEl, {
      width: mainEl.clientWidth,
      height: 265,
      layout: commonLayout,
      grid: commonGrid,
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#1e293b" },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: isIntraday,
        secondsVisible: false,
      },
      handleScroll: { vertTouchDrag: false },
    });

    const subChart: IChartApi = createChart(subEl, {
      width: subEl.clientWidth,
      height: 115,
      layout: commonLayout,
      grid: commonGrid,
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#1e293b" },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: isIntraday,
        secondsVisible: false,
      },
      handleScroll: { vertTouchDrag: false },
    });

    // Main Candlestick series
    const candleSeries = mainChart.addCandlestickSeries({
      upColor: colors.upHex,
      downColor: colors.downHex,
      borderUpColor: colors.upHex,
      borderDownColor: colors.downHex,
      wickUpColor: colors.upHex,
      wickDownColor: colors.downHex,
    });

    const candleMap = new Map<number, CandlePoint>();
    candleSeries.setData(
      chartData.candles.map((c) => {
        candleMap.set(c.time, c);
        return {
          time: c.time as Time,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        };
      })
    );

    // Moving average overlays
    for (const ma of MA_CONFIG) {
      if (!enabledMAs[ma.key]) continue;
      const pts = chartData.indicators[ma.key];
      if (!pts || pts.length === 0) continue;
      const line = mainChart.addLineSeries({
        color: ma.color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      line.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    // Sub-chart indicator
    if (subIndicator === "VOL") {
      const volSeries = subChart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceLineVisible: false,
      });
      volSeries.setData(
        chartData.candles.map((c) => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? `${colors.upHex}88` : `${colors.downHex}88`,
        }))
      );
    } else if (subIndicator === "RSI") {
      const rsiSeries = subChart.addLineSeries({
        color: "#38bdf8",
        lineWidth: 2,
        priceLineVisible: false,
      });
      rsiSeries.setData(
        chartData.indicators.rsi14.map((p) => ({
          time: p.time as Time,
          value: p.value,
        }))
      );
      rsiSeries.createPriceLine({
        price: 70,
        color: "#f43f5e88",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "70",
      });
      rsiSeries.createPriceLine({
        price: 30,
        color: "#10b98188",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "30",
      });
    } else if (subIndicator === "MACD") {
      const histSeries = subChart.addHistogramSeries({
        priceLineVisible: false,
        lastValueVisible: false,
      });
      histSeries.setData(
        chartData.indicators.macd.map((p) => ({
          time: p.time as Time,
          value: p.histogram,
          color: p.histogram >= 0 ? `${colors.upHex}99` : `${colors.downHex}99`,
        }))
      );
      const macdLine = subChart.addLineSeries({
        color: "#38bdf8",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      macdLine.setData(
        chartData.indicators.macd.map((p) => ({
          time: p.time as Time,
          value: p.macd,
        }))
      );
      const sigLine = subChart.addLineSeries({
        color: "#f59e0b",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      sigLine.setData(
        chartData.indicators.macd.map((p) => ({
          time: p.time as Time,
          value: p.signal,
        }))
      );
    }

    mainChart.timeScale().fitContent();
    subChart.timeScale().fitContent();

    // Keep main & sub chart time ranges synchronized
    let syncing = false;
    mainChart.timeScale().subscribeVisibleLogicalRangeChange((lr) => {
      if (syncing || !lr) return;
      syncing = true;
      subChart.timeScale().setVisibleLogicalRange(lr);
      syncing = false;
    });
    subChart.timeScale().subscribeVisibleLogicalRangeChange((lr) => {
      if (syncing || !lr) return;
      syncing = true;
      mainChart.timeScale().setVisibleLogicalRange(lr);
      syncing = false;
    });

    // Crosshair OHLC readout
    mainChart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredCandle(null);
        return;
      }
      const c = candleMap.get(Number(param.time));
      setHoveredCandle(c ?? null);
    });

    const handleResize = () => {
      if (mainEl) mainChart.applyOptions({ width: mainEl.clientWidth });
      if (subEl) subChart.applyOptions({ width: subEl.clientWidth });
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      mainChart.remove();
      subChart.remove();
    };
  }, [chartData, enabledMAs, range, scheme, subIndicator]);

  const latest =
    hoveredCandle ??
    (chartData && chartData.candles.length > 0
      ? chartData.candles[chartData.candles.length - 1]
      : null);

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#0d1322] overflow-hidden">
      {/* Range switcher */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-2 py-2 gap-1 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRangeChange(r)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                range === r
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* OHLC readout + MA toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] border-b border-slate-800/60">
        <div className="flex items-center gap-2 text-slate-400 tabular-nums">
          <span>開 {formatPrice(latest?.open, "")}</span>
          <span>高 {formatPrice(latest?.high, "")}</span>
          <span>低 {formatPrice(latest?.low, "")}</span>
          <span>收 {formatPrice(latest?.close, "")}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {MA_CONFIG.map((ma) => {
            const active = enabledMAs[ma.key];
            return (
              <button
                key={ma.key}
                type="button"
                onClick={() => toggleMA(ma.key)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border transition ${
                  active
                    ? "border-slate-600 bg-slate-800"
                    : "border-transparent text-slate-600"
                }`}
                style={{ color: active ? ma.color : undefined }}
              >
                {ma.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Charts canvas */}
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d1322]/75 backdrop-blur-[1px]">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
          </div>
        )}
        {!loading && (!chartData || chartData.candles.length === 0) ? (
          <div className="flex h-[380px] items-center justify-center text-sm text-slate-500">
            暫無此週期 K 線資料
          </div>
        ) : (
          <>
            <div ref={mainContainerRef} className="w-full" />
            <div className="flex items-center justify-between border-t border-slate-800/70 px-3 py-1.5">
              <span className="text-[11px] font-medium text-slate-400">
                副圖指標
              </span>
              <div className="flex items-center gap-1">
                {(["VOL", "RSI", "MACD"] as SubIndicator[]).map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() => setSubIndicator(ind)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                      subIndicator === ind
                        ? "bg-slate-700 text-sky-300"
                        : "text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {ind === "VOL" ? "成交量" : ind === "RSI" ? "RSI(14)" : "MACD"}
                  </button>
                ))}
              </div>
            </div>
            <div ref={subContainerRef} className="w-full" />
          </>
        )}
      </div>
    </div>
  );
}
