import { useCallback, useEffect, useState } from "react";
import { Bell, BellPlus, CheckCircle2, Play, Trash2 } from "lucide-react";
import { api } from "../api/client";
import type { AlertHistoryItem, PriceAlert } from "../types/stock";
import { CreateAlertModal } from "../components/CreateAlertModal";
import { alertConditionLabel, formatLocalDateTime, formatPrice } from "../utils/format";

interface Props {
  isPushSubscribed: boolean;
  onGoSettings: () => void;
  onSelectSymbol: (symbol: string) => void;
}

export function AlertsPage({
  isPushSubscribed,
  onGoSettings,
  onSelectSymbol,
}: Props) {
  const [tab, setTab] = useState<"rules" | "history">("rules");
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [history, setHistory] = useState<AlertHistoryItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, h] = await Promise.all([api.listAlerts(), api.listAlertHistory()]);
      setAlerts(a);
      setHistory(h);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckNow = async () => {
    setChecking(true);
    setCheckMsg(null);
    try {
      const res = await api.checkAlertsNow();
      setCheckMsg(
        res.triggered > 0
          ? `已觸發 ${res.triggered} 筆提醒並發送推播！`
          : "檢查完成，目前尚未有規則達到觸發價。"
      );
      await load();
    } catch {
      setCheckMsg("檢查失敗，請稍後再試。");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-2xl font-bold text-white">到價提醒</h1>
          <p className="text-xs text-slate-400">後端自動盯盤並發送 iPhone 推播</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 active:scale-95"
        >
          <BellPlus className="h-4 w-4" /> 新增
        </button>
      </div>

      {/* Push readiness banner */}
      {!isPushSubscribed && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5">
          <div className="text-xs text-amber-200">
            <div className="font-bold">本裝置尚未啟用 iOS 推播通知</div>
            <div className="text-amber-300/80 mt-0.5">
              請先將網頁「加入主畫面」，再到設定頁開啟推播權限。
            </div>
          </div>
          <button
            type="button"
            onClick={onGoSettings}
            className="shrink-0 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950"
          >
            去設定
          </button>
        </div>
      )}

      {/* Sub-tabs + Check now */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-xl bg-[#111827] border border-slate-800 p-1">
          <button
            type="button"
            onClick={() => setTab("rules")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "rules" ? "bg-slate-700 text-white" : "text-slate-400"
            }`}
          >
            監控規則 ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === "history" ? "bg-slate-700 text-white" : "text-slate-400"
            }`}
          >
            觸發紀錄 ({history.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleCheckNow}
          disabled={checking}
          className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-300 active:scale-95 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 text-sky-400" />
          {checking ? "檢查中..." : "立即檢查"}
        </button>
      </div>

      {checkMsg && (
        <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-3 py-2 text-xs text-sky-300">
          {checkMsg}
        </div>
      )}

      {tab === "rules" ? (
        alerts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#111827]/50 py-14 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-600 mb-2" />
            <p className="text-sm text-slate-400 mb-3">尚未建立任何到價提醒</p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              建立第一個提醒
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-[#111827] p-3.5"
              >
                <div
                  onClick={() => onSelectSymbol(a.symbol)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-white">{a.symbol}</span>
                    <span className="text-xs font-semibold text-sky-300 tabular-nums">
                      {alertConditionLabel(a.condition, a.target_value)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {a.include_extended ? "含盤前盤後" : "僅正規盤"} ·{" "}
                    {a.repeat_mode === "once" ? "單次觸發" : "每日一次"}
                    {a.note ? ` · ${a.note}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateAlert(a.id, { is_active: !a.is_active });
                      load();
                    }}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                      a.is_active
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : "bg-slate-800 text-slate-500 border border-slate-700"
                    }`}
                  >
                    {a.is_active ? "啟用中" : "已關閉"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteAlert(a.id);
                      load();
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#111827] py-12 text-center text-xs text-slate-500">
          目前還沒有觸發紀錄
        </div>
      ) : (
        <div className="space-y-2">
          {history.map((h) => (
            <div
              key={h.id}
              onClick={() => onSelectSymbol(h.symbol)}
              className="rounded-2xl border border-slate-800/80 bg-[#111827] p-3.5 cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-white">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  {h.symbol}
                </span>
                <span className="text-slate-500 tabular-nums">
                  {formatLocalDateTime(h.triggered_at)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">{h.message}</p>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                觸發價 {formatPrice(h.triggered_price)} · 時段 {h.market_session}
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateAlertModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={load}
      />
    </div>
  );
}
