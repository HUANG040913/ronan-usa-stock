import { useCallback, useEffect, useState } from "react";
import type { ColorScheme } from "../types/stock";

export interface AppSettings {
  colorScheme: ColorScheme;
  autoRefreshSeconds: number; // 0 = off, 20, 60
}

const STORAGE_KEY = "us_stock_pwa_settings_v1";

const DEFAULT_SETTINGS: AppSettings = {
  colorScheme: "tw",
  autoRefreshSeconds: 30,
};

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  return { settings, updateSettings };
}
