# 美股看盤 iOS PWA（US Stock Watcher）

專為個人看盤打造的 iOS PWA + FastAPI 系統，支援在 GCP `e2-micro`（1 GB RAM + 2 GB Swap）上低資源穩定運行。

## 核心功能
* **自選股清單**：即時／延遲報價、盤前盤後價格（Pre/After-market）、5 日迷你走勢圖、美東/台北雙時區開收盤狀態、台股紅漲綠跌 / 美股綠漲紅跌切換。
* **互動 K 線與技術指標**：TradingView Lightweight Charts，支援 `1D / 5D / 1M / 3M / 6M / 1Y / 5Y`、MA5 / MA20 / MA60 / MA200、成交量、RSI(14)、MACD(12, 26, 9)。
* **基本面與財報行事曆**：P/E、Forward P/E、EPS、52 週區間條、近 4 季營收與淨利長條圖、自選股未來財報日曆與近期 Beat/Miss 紀錄。
* **到價提醒與 iOS Web Push 推播**：支援目標價與漲跌幅提醒（含盤前盤後開關、單次或每日觸發），透過 VAPID 發送原生 iOS 主畫面推播。

## 部署到 GCP VM（`ronan-usa-stock.duckdns.org`）

### 1. 將本專案同步到 VM 的 `~/stock-app`
可用 GitHub（私有 Repo）或直接打包上傳至 VM 的 `~/stock-app` 目錄。

### 2. 建立 `.env` 並產生 VAPID 推播金鑰
在 VM 的 `~/stock-app` 目錄下執行：

```bash
cp .env.example .env
# 產生 iOS Web Push 所需的 VAPID 金鑰與 APP_SECRET_KEY
docker compose build backend
docker compose run --rm backend python -c "
import base64, secrets
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
b64 = lambda d: base64.urlsafe_b64encode(d).rstrip(b'=').decode()
pk = ec.generate_private_key(ec.SECP256R1())
print('VAPID_PUBLIC_KEY=' + b64(pk.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)))
print('VAPID_PRIVATE_KEY=' + b64(pk.private_numbers().private_value.to_bytes(32, 'big')))
print('APP_SECRET_KEY=' + secrets.token_urlsafe(32))
"
```

將輸出的三行與你自訂的 `APP_PASSWORD` 填入 `.env`（`nano .env`）。

### 3. 一鍵啟動全部服務
```bash
docker compose up -d --build
docker compose logs -f
```

### 4. 安裝到 iPhone 主畫面並啟用推播
1. 用 iPhone **Safari** 開啟 `https://ronan-usa-stock.duckdns.org`
2. 點底部「**分享**」按鈕 → 選「**加入主畫面**」
3. 從 iPhone 桌面點開「**美股看盤**」圖示
4. 進入右下角「**設定**」→ 點「**啟用本裝置推播**」→ 允許通知 → 點「**發送測試推播**」驗收！
# ronan-usa-stock
