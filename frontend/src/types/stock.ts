export type MarketSession = "PRE" | "REGULAR" | "POST" | "CLOSED";
export type ColorScheme = "tw" | "us"; // tw = 紅漲綠跌, us = 綠漲紅跌
export type ChartRange = "1D" | "5D" | "1M" | "3M" | "6M" | "1Y" | "5Y";
export type AlertCondition =
  | "price_above"
  | "price_below"
  | "change_pct_above"
  | "change_pct_below";
export type RepeatMode = "once" | "daily";

export interface MarketStatus {
  session: MarketSession;
  label_zh: string;
  et_time: string;
  taipei_time: string;
  is_trading_day: boolean;
}

export interface StockQuote {
  symbol: string;
  name: string;
  currency: string;
  price: number | null;
  previous_close: number | null;
  change: number | null;
  change_percent: number | null;
  day_high: number | null;
  day_low: number | null;
  volume: number | null;
  market_cap: number | null;
  market_state: MarketSession;
  extended_price: number | null;
  extended_change: number | null;
  extended_change_percent: number | null;
  extended_session: "PRE" | "POST" | null;
  sparkline: number[];
  updated_at: string;
}

export interface WatchlistResponse {
  market_status: MarketStatus;
  items: StockQuote[];
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  quote_type: string;
}

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface MacdPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export interface ChartIndicators {
  ma5: IndicatorPoint[];
  ma20: IndicatorPoint[];
  ma60: IndicatorPoint[];
  ma200: IndicatorPoint[];
  rsi14: IndicatorPoint[];
  macd: MacdPoint[];
}

export interface StockChartResponse {
  symbol: string;
  range: string;
  interval: string;
  candles: CandlePoint[];
  indicators: ChartIndicators;
}

export interface QuarterlyFinancial {
  period: string;
  revenue: number | null;
  net_income: number | null;
}

export interface EarningsHistoryItem {
  date: string;
  eps_estimate: number | null;
  eps_actual: number | null;
  surprise_pct: number | null;
}

export interface StockFundamentals {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  market_cap: number | null;
  trailing_pe: number | null;
  forward_pe: number | null;
  eps_ttm: number | null;
  forward_eps: number | null;
  price_to_book: number | null;
  dividend_yield: number | null;
  beta: number | null;
  fifty_two_week_high: number | null;
  fifty_two_week_low: number | null;
  average_volume: number | null;
  profit_margins: number | null;
  revenue_growth: number | null;
  next_earnings_date: string | null;
  quarterly_financials: QuarterlyFinancial[];
  earnings_history: EarningsHistoryItem[];
}

export interface EarningsCalendarEvent {
  symbol: string;
  name: string;
  earnings_date: string;
  timing: string;
  eps_estimate: number | null;
  eps_actual: number | null;
  surprise_pct: number | null;
  days_until: number | null;
  is_upcoming: boolean;
}

export interface PriceAlert {
  id: number;
  symbol: string;
  condition: AlertCondition;
  target_value: number;
  include_extended: boolean;
  repeat_mode: RepeatMode;
  note: string;
  is_active: boolean;
  last_triggered_at: string | null;
  created_at: string;
}

export interface AlertHistoryItem {
  id: number;
  alert_id: number | null;
  symbol: string;
  condition: string;
  target_value: number;
  triggered_price: number;
  market_session: string;
  message: string;
  triggered_at: string;
}

export interface PushConfig {
  configured: boolean;
  public_key: string;
  subscription_count: number;
}

export type BuySignalType = "PULLBACK" | "OVERSOLD" | "OVERSOLD_WEAK" | "NONE";

export interface BuyCheckItem {
  label: string;
  passed: boolean;
  detail: string;
  severity: "pass" | "fail" | "warn";
}

export interface StockBuySignal {
  symbol: string;
  profile: "tech" | "semi";
  profile_label: string;
  signal: BuySignalType;
  signal_label: string;
  summary: string;
  price: number | null;
  ma50: number | null;
  ma50_diff_pct: number | null;
  ma200: number | null;
  rsi14: number | null;
  bb_lower: number | null;
  checks: BuyCheckItem[];
}

export interface ScreenerStockItem {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  change_percent: number | null;
  ma50: number | null;
  ma50_diff_pct: number | null;
  ma200?: number | null;
  rsi14: number | null;
  buy_signal: BuySignalType;
  buy_signal_label: string;
  updated_at: string;
}

export interface ScreenerListResponse {
  key: string;
  title: string;
  market_status: MarketStatus;
  items: ScreenerStockItem[];
  updated_at: string;
}

export type GammaSignalLevel = "STRIKE" | "WATCH" | "WAIT";

export interface GammaStrikeItem {
  symbol: string;
  name: string;
  role: string;
  underlying: string;
  price: number | null;
  change_percent: number | null;
  ma50: number | null;
  ma50_diff_pct: number | null;
  ma200: number | null;
  above_ma200: boolean | null;
  rsi14: number | null;
  bb_lower: number | null;
  below_bb_lower: boolean;
  drawdown_20d_pct: number | null;
  signal: GammaSignalLevel;
  signal_label: string;
  strategy_tag: string;
  reasons: string[];
  suggested_action: string;
  signal_score: number;
  updated_at: string;
}

export interface GammaStrikeResponse {
  protocol_name: string;
  market_status: MarketStatus;
  strike_count: number;
  watch_count: number;
  wait_count: number;
  items: GammaStrikeItem[];
  updated_at: string;
}

export interface AiDeviceStockItem {
  symbol: string;
  name: string;
  category: string;
  category_label: string;
  role: string;
  price: number | null;
  change_percent: number | null;
  change_1m_pct: number | null;
  ma50: number | null;
  ma50_diff_pct: number | null;
  rsi14: number | null;
  vol_ratio: number | null;
  is_volume_surge: boolean;
  updated_at: string;
}

export interface AiDevicesResponse {
  categories: Record<string, string>;
  market_status: MarketStatus;
  items: AiDeviceStockItem[];
  updated_at: string;
}
