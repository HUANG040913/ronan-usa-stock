import { BellRing, LogOut, Send, Smartphone } from "lucide-react";
import type { AppSettings } from "../hooks/useSettings";
import { isIosDevice, isStandalonePwa } from "../hooks/usePush";
import type { PushConfig } from "../types/stock";

interface Props {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  push: {
    config: PushConfig | null;
    supported: boolean;
    isSubscribed: boolean;
    permission: NotificationPermission;
    loading: boolean;
    message: string | null;
    subscribe: () => Promise<void>;
    unsubscribe: () => Promise<void>;
    sendTest: () => Promise<void>;
  };
  authEnabled: boolean;
  onLogout: () => Promise<void>;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  push,
  authEnabled,
  onLogout,
}: Props) {
  const ios = isIosDevice();
  const standalone = isStandalonePwa();

  return (
    <div className="space-y-4 pb-8">
      <div className="pt-1">
        <h1 className="text-2xl font-bold text-white">設定</h1>
        <p className="text-xs text-slate-400">個人看盤習慣與 iPhone 推播通知</p>
      </div>

      {/* Color scheme */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4 space-y-3">
        <h2 className="text-sm font-bold text-white">漲跌配色習慣</h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ colorScheme: "tw" })}
            className={`rounded-xl border p-3 text-left transition ${
              settings.colorScheme === "tw"
                ? "border-sky-500 bg-sky-500/10"
                : "border-slate-800 bg-slate-900/60"
            }`}
          >
            <div className="text-xs font-bold text-white">台股習慣</div>
            <div className="mt-1 text-[11px]">
              <span className="text-rose-400 font-semibold">紅漲</span> /{" "}
              <span className="text-emerald-400 font-semibold">綠跌</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ colorScheme: "us" })}
            className={`rounded-xl border p-3 text-left transition ${
              settings.colorScheme === "us"
                ? "border-sky-500 bg-sky-500/10"
                : "border-slate-800 bg-slate-900/60"
            }`}
          >
            <div className="text-xs font-bold text-white">美股習慣</div>
            <div className="mt-1 text-[11px]">
              <span className="text-emerald-400 font-semibold">綠漲</span> /{" "}
              <span className="text-rose-400 font-semibold">紅跌</span>
            </div>
          </button>
        </div>
      </div>

      {/* Auto refresh */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4 space-y-3">
        <h2 className="text-sm font-bold text-white">自動更新報價頻率</h2>
        <div className="grid grid-cols-3 gap-2">
          {[
            [0, "手動更新"],
            [30, "每 30 秒"],
            [60, "每 60 秒"],
          ].map(([sec, label]) => (
            <button
              key={sec}
              type="button"
              onClick={() => onUpdateSettings({ autoRefreshSeconds: Number(sec) })}
              className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                settings.autoRefreshSeconds === Number(sec)
                  ? "border-sky-500 bg-sky-500/15 text-sky-300"
                  : "border-slate-800 bg-slate-900/60 text-slate-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* iOS Web Push */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#111827] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold text-white">iOS Web Push 推播</h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              push.isSubscribed
                ? "bg-emerald-500/15 text-emerald-400"
                : "bg-slate-800 text-slate-400"
            }`}
          >
            {push.isSubscribed ? "已訂閱本機" : "未啟用"}
          </span>
        </div>

        <div className="text-xs text-slate-400 space-y-1">
          <div>
            伺服器 VAPID 狀態：
            <span
              className={
                push.config?.configured ? "text-emerald-400 font-semibold" : "text-amber-400"
              }
            >
              {push.config?.configured ? "已設定" : "尚未設定 (.env)"}
            </span>
          </div>
          <div>已訂閱裝置數：{push.config?.subscription_count ?? 0} 台</div>
        </div>

        {ios && !standalone && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200 flex gap-2.5">
            <Smartphone className="h-5 w-5 shrink-0 text-sky-400 mt-0.5" />
            <div>
              <div className="font-bold">iPhone 安裝步驟（才能收推播）</div>
              <ol className="list-decimal pl-4 mt-1 space-y-0.5 text-sky-200/85">
                <li>點 Safari 底部中間的「分享」按鈕</li>
                <li>往下滑選「加入主畫面」</li>
                <li>從 iPhone 桌面開啟「美股看盤」圖示，再回來按下方啟用推播</li>
              </ol>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!push.isSubscribed ? (
            <button
              type="button"
              disabled={push.loading}
              onClick={push.subscribe}
              className="flex-1 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 active:scale-[0.99] disabled:opacity-50"
            >
              {push.loading ? "處理中..." : "啟用本裝置推播"}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={push.loading}
                onClick={push.sendTest}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 active:scale-[0.99] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> 發送測試推播
              </button>
              <button
                type="button"
                disabled={push.loading}
                onClick={push.unsubscribe}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
              >
                關閉推播
              </button>
            </>
          )}
        </div>

        {push.message && (
          <p className="rounded-xl bg-slate-900 px-3 py-2 text-xs text-sky-300">
            {push.message}
          </p>
        )}
      </div>

      {/* Logout */}
      {authEnabled && (
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3 text-xs font-bold text-rose-400 active:scale-[0.99]"
        >
          <LogOut className="h-4 w-4" /> 登出並鎖定 App
        </button>
      )}
    </div>
  );
}
