import type {
  AiDevicesResponse,
  AlertCondition,
  AlertHistoryItem,
  ChartRange,
  EarningsCalendarEvent,
  GammaStrikeResponse,
  PriceAlert,
  PushConfig,
  RepeatMode,
  ScreenerListResponse,
  SearchResult,
  StockBuySignal,
  StockChartResponse,
  StockFundamentals,
  StockQuote,
  WatchlistResponse,
} from "../types/stock";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore
    }
    throw new ApiError(res.status, detail);
  }

  return res.json() as Promise<T>;
}

export const api = {
  authStatus: () =>
    request<{ auth_enabled: boolean; authenticated: boolean }>("/api/auth/status"),
  login: (password: string) =>
    request<{ ok: boolean; authenticated: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  getWatchlist: (refresh = false) =>
    request<WatchlistResponse>(`/api/watchlist${refresh ? "?refresh=true" : ""}`),
  addWatchlist: (symbol: string, displayName = "") =>
    request<{ symbol: string; display_name: string }>("/api/watchlist", {
      method: "POST",
      body: JSON.stringify({ symbol, display_name: displayName }),
    }),
  removeWatchlist: (symbol: string) =>
    request<{ deleted: boolean }>(`/api/watchlist/${encodeURIComponent(symbol)}`, {
      method: "DELETE",
    }),

  searchStocks: (q: string) =>
    request<SearchResult[]>(`/api/stocks/search?q=${encodeURIComponent(q)}`),
  getQuote: (symbol: string, refresh = false) =>
    request<StockQuote>(
      `/api/stocks/${encodeURIComponent(symbol)}/quote${refresh ? "?refresh=true" : ""}`
    ),
  getChart: (symbol: string, range: ChartRange) =>
    request<StockChartResponse>(
      `/api/stocks/${encodeURIComponent(symbol)}/chart?range=${encodeURIComponent(range)}`
    ),
  getFundamentals: (symbol: string) =>
    request<StockFundamentals>(
      `/api/stocks/${encodeURIComponent(symbol)}/fundamentals`
    ),
  getBuySignal: (symbol: string) =>
    request<StockBuySignal>(
      `/api/stocks/${encodeURIComponent(symbol)}/buy-signal`
    ),

  getEarningsCalendar: () => request<EarningsCalendarEvent[]>("/api/earnings"),

  listAlerts: (symbol?: string) =>
    request<PriceAlert[]>(
      symbol ? `/api/alerts?symbol=${encodeURIComponent(symbol)}` : "/api/alerts"
    ),
  createAlert: (payload: {
    symbol: string;
    condition: AlertCondition;
    target_value: number;
    include_extended: boolean;
    repeat_mode: RepeatMode;
    note: string;
  }) =>
    request<PriceAlert>("/api/alerts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAlert: (id: number, payload: { is_active?: boolean; target_value?: number }) =>
    request<PriceAlert>(`/api/alerts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAlert: (id: number) =>
    request<{ deleted: boolean }>(`/api/alerts/${id}`, { method: "DELETE" }),
  listAlertHistory: () => request<AlertHistoryItem[]>("/api/alerts/history"),
  checkAlertsNow: () =>
    request<{ triggered: number }>("/api/alerts/check-now", { method: "POST" }),

  getPushConfig: () => request<PushConfig>("/api/push/config"),
  subscribePush: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    request<{ subscribed: boolean }>("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify(sub),
    }),
  unsubscribePush: (endpoint: string) =>
    request<{ unsubscribed: boolean }>("/api/push/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint }),
    }),
  sendTestPush: () =>
    request<{ sent: number; failed: number; removed: number }>("/api/push/test", {
      method: "POST",
    }),

  getTech50: (refresh = false) =>
    request<ScreenerListResponse>(
      `/api/screener/tech50${refresh ? "?refresh=true" : ""}`
    ),
  getSemi30: (refresh = false) =>
    request<ScreenerListResponse>(
      `/api/screener/semi30${refresh ? "?refresh=true" : ""}`
    ),
  getGammaStrike: (refresh = false) =>
    request<GammaStrikeResponse>(
      `/api/screener/gamma-strike${refresh ? "?refresh=true" : ""}`
    ),
  getAiDevices: (refresh = false) =>
    request<AiDevicesResponse>(
      `/api/screener/ai-devices${refresh ? "?refresh=true" : ""}`
    ),
};
