# Whale Signal Trader 🐋

A production-grade, 24/7 automated crypto trading bot that executes trades based on signals from the "Whale Crypto Signals" Android app.

## 🚀 Quick Start - Paper Trading (Local)

**Start testing in 5 minutes - no exchange API keys required!**

```bash
# 1. Clone and navigate
git clone <your-repo-url>
cd whale-signal-trader

# 2. Copy environment template
cp .env.example .env

# 3. Edit .env - set a secure database password
nano .env  # or vim, code, etc.
# Change POSTGRES_PASSWORD to something secure
# Leave EXCHANGE_API_KEY and EXCHANGE_API_SECRET blank for now

# 4. Start all services
chmod +x scripts/quickstart.sh
./scripts/quickstart.sh

# Or manually:
docker-compose up -d

# 5. Watch it work!
docker-compose logs -f trading-bot
```

**What just happened?**

✅ **MOCK Mode** activated - simulates exchange prices without API keys  
✅ **Paper Trading** enabled - no real money at risk  
✅ **OCR Service** ready to parse Whale signals  
✅ **$10,000 virtual balance** to test with  

**Next steps:**

1. 📱 Access Android emulator: http://localhost:6080
2. 📥 Install "Whale Crypto Signals" app in the emulator
3. 👀 Watch the OCR service detect signals: `docker-compose logs -f ocr-service`
4. 📊 Monitor paper trades: `docker-compose logs -f trading-bot`
5. 📈 View Grafana dashboard: http://localhost:3000 (admin/admin)

### 📝 Testing Phases

| Phase | Mode | Exchange API | What It Tests |
|-------|------|--------------|---------------|
| **1. MOCK** | Paper | Not needed | OCR accuracy, signal parsing |
| **2. Paper** | Paper | Required | Real prices, trade logic, risk management |
| **3. Live** | Live | Required | Real trades with real money ⚠️ |

**You're in Phase 1 (MOCK)** - perfect for initial testing!

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     Whale Signal Trader                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐      ┌──────────────┐      ┌──────────────┐ │
│  │   Android    │      │     OCR      │      │   Trading    │ │
│  │  Emulator    │─────▶│   Service    │─────▶│     Bot      │ │
│  │   (Whale)    │      │  (Python)    │      │ (TypeScript) │ │
│  └──────────────┘      └──────────────┘      └──────────────┘ │
│         │                     │                      │          │
│         │              ┌──────┴──────┐              │          │
│         │              │   Redis     │              │          │
│         │              │  (Pub/Sub)  │◀─────────────┘          │
│         │              └─────────────┘                         │
│         │                     │                                │
│         └─────────────────────┴─────────────┐                 │
│                                               │                 │
│                                        ┌──────▼──────┐          │
│                                        │ PostgreSQL  │          │
│                                        │  Database   │          │
│                                        └─────────────┘          │
│                                                                  │
│  ┌──────────────┐      ┌──────────────┐                        │
│  │ Prometheus   │◀────▶│   Grafana    │  (Monitoring)          │
│  │   Metrics    │      │  Dashboard   │                        │
│  └──────────────┘      └──────────────┘                        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Features

- **Automated Signal Detection**: OCR-based signal extraction from Android app screenshots
- **Smart Trade Execution**: Automatic position sizing with risk management
- **Multi-Target Management**: Progressive profit-taking across 5 target levels
- **Stop-Loss Protection**: Automatic stop-loss orders on all positions
- **Paper Trading Mode**: Test strategies without risking real capital
- **Real-time Monitoring**: Track all trades with Prometheus/Grafana dashboards
- **Telegram Notifications**: Instant alerts for signals, trades, and events
- **Production-Ready**: Docker-based microservices with proper logging and error handling

## 📋 Prerequisites

- Docker & Docker Compose (v2.0+)
- Exchange API credentials (Binance, Coinbase, etc.)
- Telegram Bot (optional, for notifications)
- 4GB+ RAM recommended
- Linux/macOS (Windows with WSL2)

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| OCR Service | Python 3.11, Tesseract, OpenCV |
| Trading Bot | Node.js 20, TypeScript, CCXT |
| Android Emulator | budtmo/docker-android |
| Database | PostgreSQL 16 |
| Message Queue | Redis 7 |
| Monitoring | Prometheus + Grafana |
| Orchestration | Docker Compose |

## 📦 Full Installation Guide

### Phase 1: MOCK Mode (No API Keys)

**Perfect for:** Testing OCR accuracy, signal parsing, bot logic

```bash
# 1. Setup
cp .env.example .env
# Edit .env: Set POSTGRES_PASSWORD only, leave API keys blank

# 2. Start
docker-compose up -d

# 3. Monitor
docker-compose logs -f ocr-service  # Watch signal detection
docker-compose logs -f trading-bot  # Watch paper trades
```

**Mode:** MOCK - Simulated prices, no real exchange connection  
**Risk:** Zero - Everything is simulated  
**Goal:** Validate signal parsing accuracy

---

### Phase 2: Paper Trading (Real Prices)

**Perfect for:** Testing with real market data, no financial risk

```bash
# 1. Get API keys (READ-ONLY recommended)
# Visit: https://www.binance.com/en/my/settings/api-management
# Enable: "Enable Reading" ONLY (disable trading, withdrawals)

# 2. Update .env
nano .env
# Add your API keys:
EXCHANGE_API_KEY=your_api_key_here
EXCHANGE_API_SECRET=your_secret_here

# 3. Restart trading bot
docker-compose restart trading-bot

# 4. Monitor with real prices
docker-compose logs -f trading-bot
```

**Mode:** Paper Trading - Real prices, simulated trades  
**Risk:** Zero - No real trades executed  
**Goal:** Test strategy with live market data

**Recommended testing period:** 1-2 weeks minimum

---

### Phase 3: Live Trading (Real Money) ⚠️

**WARNING:** Only proceed after successful paper trading!

```bash
# 1. Review paper trading results
docker-compose exec postgres psql -U whale_trader -d whale_trader \
  -c "SELECT * FROM trade_statistics;"

# 2. Enable trading permissions on API keys
# Binance: Enable "Enable Spot & Margin Trading"
# Enable IP whitelist for security!

# 3. Update .env
nano .env
PAPER_TRADING=false  # ⚠️ DANGER ZONE

# 4. Start with small position sizes!
MAX_POSITION_SIZE=20  # Start small: $20
RISK_PERCENTAGE=1     # Conservative: 1%

# 5. Restart
docker-compose restart trading-bot

# 6. Monitor closely
docker-compose logs -f trading-bot
```

**Mode:** LIVE - Real trades with real money  
**Risk:** HIGH - Financial loss possible  
**Recommendation:** Start small, monitor constantly, use stop-losses

---

### Setting Up Android Emulator

1. Access emulator web interface: http://localhost:6080 (noVNC)
2. Wait for Android to boot (~2 minutes on first start)
3. Open Play Store or install APK:
   - Option A: Download Whale Signals APK and drag-drop to emulator
   - Option B: Use Play Store (may require Google account)
4. Open Whale Signals app and configure
5. Keep app open on signals screen
6. OCR service will screenshot every 30 seconds (configurable)

## 🎯 Understanding the Modes

### MOCK Mode (Default - No API Keys)

```bash
# .env configuration
EXCHANGE_API_KEY=         # Leave blank
EXCHANGE_API_SECRET=      # Leave blank
PAPER_TRADING=true
```

**How it works:**
- ✅ OCR detects signals from Android app
- ✅ Bot calculates position sizes, stop-losses, targets
- ✅ Simulated prices (realistic, with small variations)
- ✅ All trade logic executes normally
- ✅ Database tracks all "trades"
- ❌ No real exchange connection

**Use for:**
- Initial setup and testing
- Validating OCR accuracy
- Learning how the bot works
- Testing configuration changes

**Limitations:**
- Prices are simulated (not real-time market data)
- Can't test exchange API integration
- Order execution timing is instant (unrealistic)

---

### Paper Trading Mode (Real Prices)

```bash
# .env configuration
EXCHANGE_API_KEY=your_key           # Required
EXCHANGE_API_SECRET=your_secret     # Required
PAPER_TRADING=true
```

**How it works:**
- ✅ Real-time price data from exchange
- ✅ All trade logic executes with real market conditions
- ✅ Realistic slippage and timing
- ✅ Database tracks all paper trades
- ❌ No real orders placed on exchange

**Use for:**
- Final testing before live trading
- Strategy validation with real market data
- Risk management testing
- Performance analysis

**Minimum testing period:** 1-2 weeks, 20+ signals

---

### Live Trading Mode (Real Money) ⚠️

```bash
# .env configuration  
EXCHANGE_API_KEY=your_key           # Trading enabled
EXCHANGE_API_SECRET=your_secret     # Trading enabled
PAPER_TRADING=false                 # ⚠️ DANGER
```

**How it works:**
- 🔴 Real orders placed on exchange
- 🔴 Real money at risk
- 🔴 Losses are permanent

**Prerequisites:**
1. ✅ Successful paper trading (profitable track record)
2. ✅ Fully understand the strategy
3. ✅ Exchange API keys with trading enabled
4. ✅ Withdrawal whitelist configured
5. ✅ IP whitelist enabled
6. ✅ 2FA enabled on exchange account

**Start small:**
```bash
MAX_POSITION_SIZE=20    # $20 per trade
RISK_PERCENTAGE=1       # 1% risk
```

**Monitor constantly for first week!**

### Accessing Services

| Service | URL | Credentials |
|---------|-----|-------------|
| Android Emulator | http://localhost:6080 | - |
| Grafana Dashboard | http://localhost:3000 | admin / (set in .env) |
| Prometheus | http://localhost:9090 | - |
| PostgreSQL | localhost:5432 | (set in .env) |
| Redis | localhost:6379 | - |

## 📊 Monitoring

### Grafana Dashboards

Access Grafana at http://localhost:3000

Default dashboards show:
- Active trades and positions
- Win/loss ratio
- Total PnL
- Signal processing stats
- System health metrics

### Database Queries

```sql
-- View all trades
SELECT * FROM trades ORDER BY created_at DESC LIMIT 10;

-- Trading statistics
SELECT * FROM trade_statistics;

-- Unprocessed signals
SELECT * FROM signals WHERE processed = FALSE;

-- Performance by symbol
SELECT 
    symbol,
    COUNT(*) as trades,
    SUM(pnl) as total_pnl,
    AVG(pnl_percentage) as avg_return
FROM trades
WHERE status = 'closed'
GROUP BY symbol
ORDER BY total_pnl DESC;
```

### Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f ocr-service
docker-compose logs -f trading-bot

# Filter by level
docker-compose logs -f trading-bot | grep ERROR
```

## 🔐 Security Best Practices

### API Keys

- **NEVER** commit API keys to git
- Use read-only API keys for testing
- Enable IP whitelisting on exchange
- Use withdrawal whitelist feature
- Store secrets in `.env` (gitignored)

### Production Deployment

```bash
# Use Docker secrets instead of env vars
docker secret create exchange_api_key ./api_key.txt
docker secret create exchange_secret ./api_secret.txt
```

### Firewall Configuration

```bash
# Allow only necessary ports
sudo ufw allow 3000/tcp  # Grafana
sudo ufw allow 9090/tcp  # Prometheus
sudo ufw deny 5432/tcp   # PostgreSQL (block external)
sudo ufw deny 6379/tcp   # Redis (block external)
```

## ⚙️ Configuration

### Trading Parameters

| Parameter | Description | Default | Recommendation |
|-----------|-------------|---------|----------------|
| `MAX_POSITION_SIZE` | Maximum position in USDT | 100 | Start small |
| `RISK_PERCENTAGE` | Risk per trade (% of capital) | 2 | 1-3% max |
| `STOP_LOSS_MULTIPLIER` | Adjust signal stop-loss | 1.0 | 0.95-1.05 |
| `SCREENSHOT_INTERVAL` | OCR check frequency (seconds) | 30 | 30-60 |

### Exchange Support

Tested exchanges (via CCXT):
- ✅ Binance
- ✅ Coinbase Pro
- ✅ Kraken
- ✅ Bybit
- ⚠️ Others (may need config adjustments)

Change exchange in `.env`:

```bash
EXCHANGE_NAME=binance  # or: coinbasepro, kraken, bybit
```

## 🧪 Testing

### Unit Tests

```bash
# OCR Service
cd ocr-service
python -m pytest tests/

# Trading Bot
cd trading-bot
npm test
```

### Integration Tests

```bash
# Test signal parsing
docker-compose exec ocr-service python src/test_ocr.py

# Test exchange connection
docker-compose exec trading-bot npm run test:exchange
```

### Manual Testing

1. Take a screenshot of a Whale signal
2. Place in `ocr-service/screenshots/test_signal.png`
3. Run parser:

```bash
docker-compose exec ocr-service python -c "
from src.ocr_parser import OCRParser
parser = OCRParser()
signal = parser.parse_screenshot('/app/screenshots/test_signal.png')
print(signal)
"
```

## 🐛 Troubleshooting

### OCR Not Detecting Signals

```bash
# Check OCR service logs
docker-compose logs ocr-service

# Verify Tesseract installation
docker-compose exec ocr-service tesseract --version

# Test screenshot manually
docker-compose exec ocr-service ls -la /app/screenshots/
```

### Trading Bot Not Receiving Signals

```bash
# Check Redis connectivity
docker-compose exec redis redis-cli ping

# Check subscription
docker-compose exec redis redis-cli
> PUBSUB CHANNELS
> PUBLISH whale:signals:new "test"

# Restart services
docker-compose restart redis trading-bot
```

### Database Connection Issues

```bash
# Check PostgreSQL status
docker-compose exec postgres pg_isready

# Connect to database
docker-compose exec postgres psql -U whale_trader -d whale_trader

# View recent errors
docker-compose logs postgres | tail -50
```

### Android Emulator Issues

```bash
# Restart emulator
docker-compose restart android-emulator

# Check ADB connection
docker-compose exec ocr-service adb devices

# Reconnect ADB
docker-compose exec ocr-service adb connect android-emulator:5555
```

## 📈 Performance Optimization

### Database

```sql
-- Add custom indices for queries
CREATE INDEX idx_trades_created_at_desc ON trades(created_at DESC);

-- Vacuum regularly (in cron)
VACUUM ANALYZE trades;
```

### Redis

```bash
# Increase memory limit if needed
# Edit docker-compose.yml, add to redis command:
--maxmemory 512mb --maxmemory-policy allkeys-lru
```

### OCR Service

- Reduce `SCREENSHOT_INTERVAL` if signals are infrequent
- Optimize Tesseract config for speed vs accuracy
- Use GPU acceleration (requires NVIDIA Docker)

## 🔄 Maintenance

### Daily Tasks

```bash
# Check system health
docker-compose ps
docker stats

# Review recent trades
docker-compose exec postgres psql -U whale_trader -d whale_trader \
  -c "SELECT * FROM trades WHERE created_at > NOW() - INTERVAL '24 hours';"
```

### Weekly Tasks

```bash
# Backup database
docker-compose exec postgres pg_dump -U whale_trader whale_trader > backup_$(date +%Y%m%d).sql

# Clean old screenshots
find ocr-service/screenshots -mtime +7 -delete

# Review logs for errors
docker-compose logs --since 7d | grep ERROR > errors_weekly.log
```

### Updates

```bash
# Pull latest images
docker-compose pull

# Rebuild services
docker-compose build --no-cache

# Apply updates
docker-compose up -d
```

## 📚 Project Structure

```
whale-signal-trader/
├── ocr-service/              # Python OCR microservice
│   ├── src/
│   │   ├── main.py          # Entry point
│   │   ├── adb_client.py    # Android automation
│   │   ├── ocr_parser.py    # Signal extraction
│   │   ├── database.py      # PostgreSQL operations
│   │   └── redis_client.py  # Redis pub/sub
│   ├── Dockerfile
│   └── requirements.txt
│
├── trading-bot/              # TypeScript trading bot
│   ├── src/
│   │   ├── main.ts          # Entry point
│   │   ├── services/        # Core services
│   │   │   ├── database.ts  # Database service
│   │   │   ├── exchange.ts  # CCXT exchange
│   │   │   ├── redis.ts     # Redis client
│   │   │   ├── telegram.ts  # Notifications
│   │   │   └── trader.ts    # Trading logic
│   │   ├── types/           # TypeScript types
│   │   └── utils/           # Helpers
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
├── monitoring/               # Monitoring stack
│   ├── prometheus/
│   │   └── prometheus.yml
│   └── grafana/
│       ├── dashboards/
│       └── datasources/
│
├── scripts/
│   └── init-db.sql          # Database schema
│
├── docker-compose.yml        # Service orchestration
├── .env.example             # Environment template
└── README.md                # This file
```

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## ⚠️ Disclaimer

**This software is for educational purposes only. Trading cryptocurrencies carries significant risk.**

- Not financial advice
- No guarantees of profit
- Test thoroughly before live trading
- Only risk capital you can afford to lose
- Check local regulations
- Author not liable for financial losses

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- [CCXT](https://github.com/ccxt/ccxt) - Exchange integration
- [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) - OCR engine
- [Docker Android](https://github.com/budtmo/docker-android) - Android emulator

## 📞 Support

- 🐛 Issues: [GitHub Issues](https://github.com/yourusername/whale-signal-trader/issues)
- 💬 Discussions: [GitHub Discussions](https://github.com/yourusername/whale-signal-trader/discussions)
- 📧 Email: your.email@example.com

---

**Built with ❤️ for automated crypto trading**
