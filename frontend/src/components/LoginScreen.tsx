import { useState } from "react";
import { Lock, TrendingUp } from "lucide-react";
import { api } from "../api/client";

interface Props {
  onSuccess: () => void;
}

export function LoginScreen({ onSuccess }: Props) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.login(password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "密碼錯誤");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#090d16] px-6 safe-top safe-bottom">
      <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/30">
          <TrendingUp className="h-7 w-7 text-sky-400" />
        </div>
        <h1 className="text-center text-xl font-bold text-white">美股看盤</h1>
        <p className="mt-1 text-center text-xs text-slate-400">
          請輸入個人存取密碼以解鎖
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="輸入密碼"
              autoFocus
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {error && <p className="text-center text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 active:scale-[0.99] transition disabled:opacity-50"
          >
            {loading ? "驗證中..." : "進入看盤"}
          </button>
        </form>
      </div>
    </div>
  );
}
