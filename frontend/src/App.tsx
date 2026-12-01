import { useCallback, useEffect, useState } from "react";
import { Bell, Cpu, Crosshair, LineChart, Settings } from "lucide-react";
import { api, ApiError } from "./api/client";
import type { MarketStatus, StockQuote } from "./types/stock";
import { useSettings } from "./hooks/useSettings";
import { usePush } from "./hooks/usePush";
import { LoginScreen } from "./components/LoginScreen";
import { MarketPage } from "./pages/MarketPage";
import { PlaybookPage } from "./pages/PlaybookPage";
import { AiDevicesPage } from "./pages/AiDevicesPage";
import { TrackerPage } from "./pages/TrackerPage";
import { StockDetailPage } from "./pages/StockDetailPage";
import { SettingsPage } from "./pages/SettingsPage";

type TabKey = "market" | "playbook" | "ai_devices" | "tracker" | "settings";

export function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [tab, setTab] = useState<TabKey>("market");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const sym = params.get("symbol");
    return sym ? sym.toUpperCase() : null;
  });

  const [watchlist, setWatchlist] = useState<StockQuote[]>([]);
  const [marketStatus, setMarketStatus] = useState<MarketStatus | null>(null);
  const [loadingWatchlist, setLoadingWatchlist] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const { settings, updateSettings } = useSettings();
  const push = usePush();

  const checkAuth = useCallback(async () => {
    try {
      const res = await api.authStatus();
      setAuthEnabled(res.auth_enabled);
      setAuthenticated(res.authenticated);
    } catch {
      setAuthenticated(false);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const fetchWatchlist = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const data = await api.getWatchlist(force);
      setWatchlist(data.items);
      setMarketStatus(data.market_status);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthenticated(false);
      }
    } finally {
      setLoadingWatchlist(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    fetchWatchlist(false);
    push.refreshStatus();
  }, [authenticated, fetchWatchlist, push.refreshStatus]);

  useEffect(() => {
    if (!authenticated || settings.autoRefreshSeconds <= 0) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && !selectedSymbol) {
        fetchWatchlist(false);
      }
    }, settings.autoRefreshSeconds * 1000);
    return () => clearInterval(id);
  }, [authenticated, settings.autoRefreshSeconds, selectedSymbol, fetchWatchlist]);

  const handleRemoveSymbol = async (symbol: string) => {
    await api.removeWatchlist(symbol);
    setWatchlist((prev) => prev.filter((item) => item.symbol !== symbol));
  };

  const handleToggleWatchlist = async (
    symbol: string,
    name: string,
    currentlyIn: boolean
  ) => {
    if (currentlyIn) {
      await handleRemoveSymbol(symbol);
    } else {
      await api.addWatchlist(symbol, name);
      await fetchWatchlist(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090d16]">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <LoginScreen
        onSuccess={() => {
          setAuthenticated(true);
        }}
      />
    );
  }

  const initialQuote = selectedSymbol
    ? watchlist.find((w) => w.symbol === selectedSymbol)
    : undefined;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      {/* Main scrollable area */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-3 pb-24 safe-top">
        {selectedSymbol ? (
          <StockDetailPage
            symbol={selectedSymbol}
            initialQuote={initialQuote}
            inWatchlist={watchlist.some((w) => w.symbol === selectedSymbol)}
            scheme={settings.colorScheme}
            onBack={() => setSelectedSymbol(null)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        ) : tab === "market" ? (
          <MarketPage
            watchlist={watchlist}
            marketStatus={marketStatus}
            loadingWatchlist={loadingWatchlist}
            refreshingWatchlist={refreshing}
            scheme={settings.colorScheme}
            onRefreshWatchlist={() => fetchWatchlist(true)}
            onSelectSymbol={(sym) => setSelectedSymbol(sym)}
            onRemoveSymbol={handleRemoveSymbol}
            onStockAdded={() => fetchWatchlist(false)}
          />
        ) : tab === "playbook" ? (
          <PlaybookPage
            scheme={settings.colorScheme}
            onSelectSymbol={(sym) => setSelectedSymbol(sym)}
          />
        ) : tab === "ai_devices" ? (
          <AiDevicesPage
            scheme={settings.colorScheme}
            onSelectSymbol={(sym) => setSelectedSymbol(sym)}
          />
        ) : tab === "tracker" ? (
          <TrackerPage
            isPushSubscribed={push.isSubscribed}
            onGoSettings={() => setTab("settings")}
            onSelectSymbol={(sym) => setSelectedSymbol(sym)}
          />
        ) : (
          <SettingsPage
            settings={settings}
            onUpdateSettings={updateSettings}
            push={push}
            authEnabled={authEnabled}
            onLogout={async () => {
              await api.logout();
              setAuthenticated(false);
            }}
          />
        )}
      </main>

      {/* Native iOS-style frosted 5-Tab Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-[#0b101d]/90 backdrop-blur-xl safe-bottom">
        <div className="mx-auto grid max-w-xl grid-cols-5 px-1.5 py-1.5">
          {(
            [
              ["market", "行情", LineChart],
              ["playbook", "我的玩法", Crosshair],
              ["ai_devices", "AI 裝置", Cpu],
              ["tracker", "提醒/財報", Bell],
              ["settings", "設定", Settings],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = !selectedSymbol && tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedSymbol(null);
                  setTab(key);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition ${
                  active ? "text-sky-400" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-semibold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
