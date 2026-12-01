from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class UniverseItem:
    symbol: str
    name: str
    category: str = ""
    role: str = ""
    underlying: str = ""


# 1.1 美股前 50 科技股（涵蓋七巨頭 + 那斯達克/標普核心科技龍頭）
TECH_TOP_50: list[UniverseItem] = [
    UniverseItem("AAPL", "Apple"),
    UniverseItem("MSFT", "Microsoft"),
    UniverseItem("NVDA", "NVIDIA"),
    UniverseItem("GOOGL", "Alphabet"),
    UniverseItem("AMZN", "Amazon"),
    UniverseItem("META", "Meta"),
    UniverseItem("TSLA", "Tesla"),
    UniverseItem("AVGO", "Broadcom"),
    UniverseItem("TSM", "TSMC"),
    UniverseItem("ORCL", "Oracle"),
    UniverseItem("NFLX", "Netflix"),
    UniverseItem("CRM", "Salesforce"),
    UniverseItem("PLTR", "Palantir"),
    UniverseItem("AMD", "AMD"),
    UniverseItem("CSCO", "Cisco"),
    UniverseItem("IBM", "IBM"),
    UniverseItem("NOW", "ServiceNow"),
    UniverseItem("ADBE", "Adobe"),
    UniverseItem("ACN", "Accenture"),
    UniverseItem("TXN", "Texas Instruments"),
    UniverseItem("QCOM", "Qualcomm"),
    UniverseItem("INTU", "Intuit"),
    UniverseItem("AMAT", "Applied Materials"),
    UniverseItem("PANW", "Palo Alto"),
    UniverseItem("ANET", "Arista Networks"),
    UniverseItem("CRWD", "CrowdStrike"),
    UniverseItem("MU", "Micron"),
    UniverseItem("ADI", "Analog Devices"),
    UniverseItem("KLAC", "KLA Corp"),
    UniverseItem("LRCX", "Lam Research"),
    UniverseItem("APP", "AppLovin"),
    UniverseItem("SNPS", "Synopsys"),
    UniverseItem("CDNS", "Cadence"),
    UniverseItem("INTC", "Intel"),
    UniverseItem("APH", "Amphenol"),
    UniverseItem("FTNT", "Fortinet"),
    UniverseItem("MRVL", "Marvell"),
    UniverseItem("NXPI", "NXP Semi"),
    UniverseItem("WDAY", "Workday"),
    UniverseItem("ADSK", "Autodesk"),
    UniverseItem("NET", "Cloudflare"),
    UniverseItem("DDOG", "Datadog"),
    UniverseItem("SNOW", "Snowflake"),
    UniverseItem("DELL", "Dell Tech"),
    UniverseItem("TEAM", "Atlassian"),
    UniverseItem("ZS", "Zscaler"),
    UniverseItem("ARM", "Arm Holdings"),
    UniverseItem("MCHP", "Microchip"),
    UniverseItem("MPWR", "Monolithic Power"),
    UniverseItem("SHOP", "Shopify"),
]

# 1.2 費城半導體前 30 成分股
SEMI_TOP_30: list[UniverseItem] = [
    UniverseItem("NVDA", "NVIDIA"),
    UniverseItem("AVGO", "Broadcom"),
    UniverseItem("TSM", "TSMC"),
    UniverseItem("AMD", "AMD"),
    UniverseItem("TXN", "Texas Instruments"),
    UniverseItem("QCOM", "Qualcomm"),
    UniverseItem("ASML", "ASML"),
    UniverseItem("AMAT", "Applied Materials"),
    UniverseItem("MU", "Micron"),
    UniverseItem("ADI", "Analog Devices"),
    UniverseItem("KLAC", "KLA Corp"),
    UniverseItem("LRCX", "Lam Research"),
    UniverseItem("ARM", "Arm Holdings"),
    UniverseItem("INTC", "Intel"),
    UniverseItem("MRVL", "Marvell"),
    UniverseItem("NXPI", "NXP Semi"),
    UniverseItem("MPWR", "Monolithic Power"),
    UniverseItem("MCHP", "Microchip"),
    UniverseItem("ON", "ON Semiconductor"),
    UniverseItem("TER", "Teradyne"),
    UniverseItem("ENTG", "Entegris"),
    UniverseItem("COHR", "Coherent"),
    UniverseItem("SWKS", "Skyworks"),
    UniverseItem("QRVO", "Qorvo"),
    UniverseItem("LSCC", "Lattice Semi"),
    UniverseItem("ONTO", "Onto Innovation"),
    UniverseItem("AMKR", "Amkor Tech"),
    UniverseItem("RMBS", "Rambus"),
    UniverseItem("GFS", "GlobalFoundries"),
    UniverseItem("STM", "STMicroelectronics"),
]

# 2.1 Gamma Strike Protocol — 前 10 大三倍槓桿 ETF
GAMMA_STRIKE_TOP_10: list[UniverseItem] = [
    UniverseItem("TQQQ", "納斯達克 100 3x", role="大型科技成長", underlying="QQQ"),
    UniverseItem("SOXL", "費城半導體 3x", role="半導體晶片", underlying="SOXX"),
    UniverseItem("UPRO", "標普 500 3x (ProShares)", role="美股大盤", underlying="SPY"),
    UniverseItem("SPXL", "標普 500 3x (Direxion)", role="美股大盤", underlying="SPY"),
    UniverseItem("TECL", "美國科技板塊 3x", role="核心科技", underlying="XLK"),
    UniverseItem("TNA", "羅素 2000 小型股 3x", role="中小型成長", underlying="IWM"),
    UniverseItem("UDOW", "道瓊工業 30 3x", role="藍籌價值", underlying="DIA"),
    UniverseItem("FAS", "美國金融板塊 3x", role="銀行與金融", underlying="XLF"),
    UniverseItem("LABU", "美國生技板塊 3x", role="高波動生技", underlying="XBI"),
    UniverseItem("DFEN", "航太與國防 3x", role="國防軍工", underlying="ITA"),
]

# 3. 探索 AI 新裝置 — 四大賽道
AI_DEVICE_CATEGORIES: dict[str, str] = {
    "wearables": "AI 眼鏡 / 穿戴",
    "edge_ai": "AI PC / 邊緣晶片",
    "robotics": "人形機器人 / 具身 AI",
    "auto_voice": "車載 / 語音感測",
}

AI_DEVICES_UNIVERSE: list[UniverseItem] = [
    # AI 眼鏡 / 穿戴
    UniverseItem("META", "Meta", category="wearables", role="Ray-Ban AI 眼鏡 / Orion AR"),
    UniverseItem("AAPL", "Apple", category="wearables", role="Vision Pro / AI 穿戴生態"),
    UniverseItem("QCOM", "Qualcomm", category="wearables", role="Snapdragon XR / 眼鏡主晶片"),
    UniverseItem("SONY", "Sony", category="wearables", role="AR/VR Micro-OLED 面板"),
    UniverseItem("SNAP", "Snap", category="wearables", role="Spectacles AR 眼鏡"),
    UniverseItem("VUZI", "Vuzix", category="wearables", role="智慧眼鏡光波導 / 終端"),
    UniverseItem("KOPN", "Kopin", category="wearables", role="微型顯示器 / 穿戴光學"),
    # AI PC / 邊緣運算晶片
    UniverseItem("NVDA", "NVIDIA", category="edge_ai", role="AI PC RTX / 邊緣運算平台"),
    UniverseItem("AMD", "AMD", category="edge_ai", role="Ryzen AI NPU 處理器"),
    UniverseItem("ARM", "Arm Holdings", category="edge_ai", role="邊緣 AI 低功耗架構核心"),
    UniverseItem("INTC", "Intel", category="edge_ai", role="Core Ultra AI PC 晶片"),
    UniverseItem("DELL", "Dell Tech", category="edge_ai", role="AI PC / AI 工作站整機"),
    UniverseItem("HPQ", "HP Inc.", category="edge_ai", role="AI PC 終端品牌"),
    UniverseItem("AMBA", "Ambarella", category="edge_ai", role="邊緣 AI 視覺 SoC"),
    UniverseItem("LSCC", "Lattice Semi", category="edge_ai", role="低功耗邊緣 AI FPGA"),
    UniverseItem("SYNA", "Synaptics", category="edge_ai", role="AIoT 邊緣運算與觸控晶片"),
    # 人形機器人 / 具身 AI
    UniverseItem("TSLA", "Tesla", category="robotics", role="Optimus 人形機器人 / FSD"),
    UniverseItem("ISRG", "Intuitive Surgical", category="robotics", role="達文西醫療手術機器人"),
    UniverseItem("SYM", "Symbotic", category="robotics", role="AI 智慧倉儲機器人系統"),
    UniverseItem("TER", "Teradyne", category="robotics", role="UR 協作機器人 / 自主移動"),
    UniverseItem("SERV", "Serve Robotics", category="robotics", role="AI 自動配送機器人"),
    UniverseItem("RR", "Richtech Robotics", category="robotics", role="商用服務型 AI 機器人"),
    UniverseItem("PATH", "UiPath", category="robotics", role="企業自動化與 AI Agent"),
    # 車載 / 語音 / 感測終端
    UniverseItem("SOUN", "SoundHound AI", category="auto_voice", role="車載與終端語音 AI"),
    UniverseItem("MBLY", "Mobileye", category="auto_voice", role="自駕視覺晶片與 ADAS"),
    UniverseItem("AUR", "Aurora Innovation", category="auto_voice", role="自駕卡車 AI 系統"),
    UniverseItem("OUST", "Ouster", category="auto_voice", role="機器人與自駕數位 LiDAR"),
    UniverseItem("HSAI", "Hesai Group", category="auto_voice", role="車載與機器人光達感測"),
    UniverseItem("NXPI", "NXP Semi", category="auto_voice", role="車用雷達與邊緣 MCU"),
    UniverseItem("STM", "STMicroelectronics", category="auto_voice", role="感測器 / 邊緣微控制器"),
]
