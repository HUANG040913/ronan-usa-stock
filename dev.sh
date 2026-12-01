#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

# Ensure NVM Node is on PATH if present
if [ -d "$HOME/.nvm/versions/node" ]; then
  LATEST_NODE_BIN="$(ls -d "$HOME/.nvm/versions/node"/*/bin 2>/dev/null | sort -V | tail -n 1 || true)"
  if [ -n "$LATEST_NODE_BIN" ]; then
    export PATH="$LATEST_NODE_BIN:$PATH"
  fi
fi
export PATH="$HOME/.local/bin:$PATH"

mkdir -p "$ROOT_DIR/data"

cleanup() {
  echo ""
  echo "正在停止本機預覽伺服器..."
  kill "${BACK_PID:-}" "${FRONT_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "=== 1. 啟動 FastAPI 後端 (http://127.0.0.1:8000) ==="
export DB_PATH="$ROOT_DIR/data/dev.db"
export APP_PASSWORD=""
export ENABLE_SCHEDULER="false"

if command -v uv >/dev/null 2>&1; then
  if [ ! -d "$BACKEND_DIR/.venv" ]; then
    echo "首次使用：用 uv 建立 Python 3.12 虛擬環境並安裝套件..."
    uv venv --python 3.12 "$BACKEND_DIR/.venv"
    uv pip install --python "$BACKEND_DIR/.venv/bin/python" -r "$BACKEND_DIR/requirements.txt"
  fi
  (cd "$BACKEND_DIR" && "$BACKEND_DIR/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 --reload) &
  BACK_PID=$!
elif [ -x "$BACKEND_DIR/.venv/bin/uvicorn" ]; then
  (cd "$BACKEND_DIR" && "$BACKEND_DIR/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 --reload) &
  BACK_PID=$!
else
  echo "尚未偵測到 uv 或 backend/.venv。"
  echo "請先執行以下任一行一次安裝（推薦 uv，免 sudo、3 秒完成）："
  echo "  curl -LsSf https://astral.sh/uv/install.sh | sh"
  exit 1
fi

echo "=== 2. 啟動 React PWA 前端 (http://localhost:5173) ==="
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  npm --prefix "$FRONTEND_DIR" install --no-audit --no-fund
fi
npm --prefix "$FRONTEND_DIR" run dev &
FRONT_PID=$!

echo ""
echo "本機預覽已啟動！"
echo "  電腦／手機模擬網址：http://localhost:5173"
echo "  後端 API 文件：     http://127.0.0.1:8000/docs"
echo "  按 Ctrl + C 即可同時關閉前後端。"
echo ""

wait
