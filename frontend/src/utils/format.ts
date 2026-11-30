import type { AlertCondition, ColorScheme } from "../types/stock";

export function formatPrice(val: number | null | undefined, prefix = "$"): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "--";
  return `${prefix}${val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSigned(val: number | null | undefined, suffix = ""): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "--";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}${suffix}`;
}

export function formatLargeNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "--";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}

export function formatPercentRatio(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "--";
  return `${(val * 100).toFixed(2)}%`;
}

export function getTrendColors(scheme: ColorScheme) {
  if (scheme === "tw") {
    return {
      upHex: "#f43f5e", // rose-500 (紅漲)
      downHex: "#10b981", // emerald-500 (綠跌)
      upText: "text-rose-400",
      downText: "text-emerald-400",
      upBg: "bg-rose-500/15 text-rose-400 border-rose-500/30",
      downBg: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    };
  }
  return {
    upHex: "#10b981", // emerald-500 (綠漲)
    downHex: "#f43f5e", // rose-500 (紅跌)
    upText: "text-emerald-400",
    downText: "text-rose-400",
    upBg: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    downBg: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  };
}

export function trendClass(
  value: number | null | undefined,
  scheme: ColorScheme,
  asBadge = false
): string {
  const c = getTrendColors(scheme);
  if (value === null || value === undefined || value === 0) {
    return asBadge
      ? "bg-slate-700/40 text-slate-300 border-slate-600/40"
      : "text-slate-400";
  }
  if (value > 0) return asBadge ? c.upBg : c.upText;
  return asBadge ? c.downBg : c.downText;
}

export function alertConditionLabel(cond: AlertCondition, target: number): string {
  switch (cond) {
    case "price_above":
      return `價格 ≥ $${target.toFixed(2)}`;
    case "price_below":
      return `價格 ≤ $${target.toFixed(2)}`;
    case "change_pct_above":
      return `漲幅 ≥ +${target.toFixed(2)}%`;
    case "change_pct_below":
      return `跌幅 ≤ ${target.toFixed(2)}%`;
  }
}

export function formatLocalDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}
