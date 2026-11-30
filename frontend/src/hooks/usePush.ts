import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { PushConfig } from "../types/stock";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isStandalonePwa(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia("(display-mode: standalone)").matches
  );
}

export function isIosDevice(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function usePush() {
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "default"
  );
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const refreshStatus = useCallback(async () => {
    try {
      const cfg = await api.getPushConfig();
      setConfig(cfg);
    } catch {
      // ignore when unauthenticated
    }

    if (!supported) return;
    setPermission(Notification.permission);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setIsSubscribed(Boolean(sub));
    } catch {
      setIsSubscribed(false);
    }
  }, [supported]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const subscribe = useCallback(async () => {
    setMessage(null);
    if (!supported) {
      setMessage("此瀏覽器不支援 Web Push。在 iPhone 請先「加入主畫面」再從桌面開啟。");
      return;
    }
    if (!config?.configured || !config.public_key) {
      setMessage("後端尚未設定 VAPID 金鑰，請先於伺服器 .env 填入 VAPID_PUBLIC_KEY 與 VAPID_PRIVATE_KEY。");
      return;
    }

    setLoading(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setMessage("通知權限被拒絕，請至 iPhone 設定 → 通知中開啟權限。");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.public_key),
      });

      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("無效的推播訂閱資料");
      }
      await api.subscribePush({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      });
      setIsSubscribed(true);
      setMessage("已成功啟用本裝置的到價推播通知！");
      await refreshStatus();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "訂閱推播失敗");
    } finally {
      setLoading(false);
    }
  }, [config, refreshStatus, supported]);

  const unsubscribe = useCallback(async () => {
    if (!supported) return;
    setLoading(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api.unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setIsSubscribed(false);
      setMessage("已取消本裝置的推播訂閱");
      await refreshStatus();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "取消訂閱失敗");
    } finally {
      setLoading(false);
    }
  }, [refreshStatus, supported]);

  const sendTest = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.sendTestPush();
      if (res.sent > 0) {
        setMessage(`已發送測試推播至 ${res.sent} 台裝置，請查看通知中心！`);
      } else {
        setMessage("沒有已訂閱的裝置可發送，請先點擊「啟用推播」。");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "測試推播失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    config,
    supported,
    isSubscribed,
    permission,
    loading,
    message,
    subscribe,
    unsubscribe,
    sendTest,
    refreshStatus,
  };
}
