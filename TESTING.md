# Testing Guide - Whale Signal Trader

Complete testing workflow from MOCK to Live trading.

## 🎯 Testing Philosophy

**Never skip phases.** Each phase validates different aspects:

1. **MOCK Mode** → OCR and logic validation
2. **Paper Trading** → Real market conditions
3. **Live Trading** → Small position testing
4. **Production** → Full-scale deployment

---

## Phase 1: MOCK Mode Testing (Day 1-3)

### Goals
- ✅ Verify OCR can parse signals correctly
- ✅ Validate trade logic (position sizing, SL, TP)
- ✅ Test notification system
- ✅ Ensure system stability

### Setup

```bash
# 1. Clean start
docker-compose down -v
cp .env.example .env

# 2. Edit .env
nano .env
# Set: POSTGRES_PASSWORD=your_secure_password
# Leave API keys BLANK

# 3. Start
docker-compose up -d

# 4. Monitor
docker-compose logs -f
```

### Validation Checklist

#### OCR Service Tests

```bash
# Check OCR service is running
docker-compose ps ocr-service

# Watch for screenshot captures
docker-compose logs -f ocr-service | grep "screenshot_captured"

# Verify signal parsing
docker-compose logs ocr-service | grep "signal_parsed"
```

**Expected output:**
```json
{"level":"info","module":"ocr","screenshot_captured":"...","count":1}
{"level":"info","module":"ocr","signal_parsed_successfully":"...","symbol":"BTCUSDT"}
```

#### Database Tests

```bash
# Connect to database
docker-compose exec postgres psql -U whale_trader -d whale_trader

# Check signals table
SELECT signal_id, symbol, current_price, confidence_score, processed 
FROM signals 
ORDER BY created_at DESC 
LIMIT 5;

# Check trades table
SELECT id, symbol, entry_price, quantity, status, paper_trading
FROM trades 
ORDER BY opened_at DESC 
LIMIT 5;

# View statistics
SELECT * FROM trade_statistics;

# Exit
\q
```

**Expected:** At least one signal captured and one paper trade created

#### Trading Bot Tests

```bash
# Check trading bot logs
docker-compose logs trading-bot | grep "Trade opened"

# Verify MOCK mode is active
docker-compose logs trading-bot | grep "MOCK mode"

# Check position sizing
docker-compose logs trading-bot | grep "Position calculated"
```

**Expected output:**
```json
{"level":"warn","module":"exchange","msg":"No exchange API keys found - running in MOCK mode"}
{"level":"info","module":"trader","msg":"Position calculated","quantity":...}
{"level":"info","module":"trader","msg":"Trade opened successfully"}
```

### Manual Signal Test

If no signals appear automatically, test with a sample:

```bash
# 1. Create test signal in database
docker-compose exec postgres psql -U whale_trader -d whale_trader << EOF
INSERT INTO signals (signal_id, symbol, current_price, stop_loss, targets, processed)
VALUES (
    'TEST_001',
    'BTCUSDT',
    67000.00,
    65000.00,
    '[
        {"number":1, "price":"68000", "percentage":"1.49", "hit":false},
        {"number":2, "price":"69000", "percentage":"2.99", "hit":false},
        {"number":3, "price":"70000", "percentage":"4.48", "hit":false}
    ]'::jsonb,
    false
);
EOF

# 2. Publish signal to Redis
docker-compose exec redis redis-cli << EOF
PUBLISH whale:signals:new '{
  "signal_id": "TEST_001",
  "symbol": "BTCUSDT",
  "current_price": "67000",
  "stop_loss": "65000",
  "targets": [
    {"number":1, "price":"68000", "percentage":"1.49"},
    {"number":2, "price":"69000", "percentage":"2.99"},
    {"number":3, "price":"70000", "percentage":"4.48"}
  ],
  "confidence_score": 1.0,
  "timestamp": "2026-03-17T20:00:00Z"
}'
EOF

# 3. Check trading bot response
docker-compose logs -f trading-bot
```

**Expected:** Bot should process signal and create paper trade

### Success Criteria

- [ ] OCR service captures screenshots every 30 seconds
- [ ] At least 1 signal successfully parsed
- [ ] Trading bot receives signal via Redis
- [ ] Paper trade created in database
- [ ] Position size calculated correctly
- [ ] Mock prices used (no exchange errors)
- [ ] Telegram notification sent (if configured)
- [ ] No critical errors in logs

**If all pass:** Proceed to Phase 2 ✅

---

## Phase 2: Paper Trading with Real Prices (Week 1-2)

### Goals
- ✅ Test with real market data
- ✅ Validate trade execution timing
- ✅ Assess win rate and profitability
- ✅ Fine-tune parameters

### Setup

```bash
# 1. Get read-only API keys from Binance
# https://www.binance.com/en/my/settings/api-management
# Enable ONLY: "Enable Reading"
# DO NOT enable: Trading, Withdrawals

# 2. Update .env
nano .env
EXCHANGE_API_KEY=your_read_only_key
EXCHANGE_API_SECRET=your_secret
PAPER_TRADING=true  # Keep true!

# 3. Restart trading bot
docker-compose restart trading-bot

# 4. Verify connection
docker-compose logs trading-bot | grep "Paper trading mode enabled"
```

**Expected output:**
```
Paper trading mode enabled (real exchange prices)
```

### Daily Monitoring

```bash
# Morning check
docker-compose ps  # All services healthy?
docker-compose logs --tail=50 trading-bot | grep ERROR  # Any errors?

# View today's trades
docker-compose exec postgres psql -U whale_trader -d whale_trader -c "
SELECT 
    symbol, 
    entry_price, 
    status, 
    pnl, 
    pnl_percentage,
    opened_at
FROM trades 
WHERE opened_at > CURRENT_DATE 
ORDER BY opened_at DESC;
"

# Check balance
docker-compose logs trading-bot | grep "Paper balance updated" | tail -1
```

### Performance Analysis (After 1 Week)

```bash
# Weekly statistics
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
-- Overall stats
SELECT * FROM trade_statistics;

-- Win rate by symbol
SELECT 
    symbol,
    COUNT(*) as total_trades,
    COUNT(*) FILTER (WHERE pnl > 0) as wins,
    COUNT(*) FILTER (WHERE pnl < 0) as losses,
    ROUND(100.0 * COUNT(*) FILTER (WHERE pnl > 0) / COUNT(*), 2) as win_rate_pct,
    ROUND(SUM(pnl)::numeric, 2) as total_pnl,
    ROUND(AVG(pnl_percentage)::numeric, 2) as avg_return_pct
FROM trades 
WHERE status = 'closed'
GROUP BY symbol
ORDER BY total_pnl DESC;

-- Worst trades (learn from losses)
SELECT 
    symbol, 
    entry_price, 
    pnl,
    pnl_percentage,
    opened_at,
    closed_at
FROM trades 
WHERE status = 'closed' AND pnl < 0
ORDER BY pnl ASC
LIMIT 5;

-- Best trades
SELECT 
    symbol, 
    entry_price, 
    pnl,
    pnl_percentage,
    opened_at,
    closed_at
FROM trades 
WHERE status = 'closed' AND pnl > 0
ORDER BY pnl DESC
LIMIT 5;
EOF
```

### Success Criteria (Minimum 2 weeks, 20+ signals)

- [ ] Win rate > 50% (60%+ is excellent)
- [ ] Average PnL per trade > 0
- [ ] Total PnL positive
- [ ] Maximum drawdown acceptable (< 20%)
- [ ] No system errors or crashes
- [ ] Stop losses executing correctly
- [ ] Target profit levels hitting appropriately

**If metrics poor:** Tune parameters, continue paper trading  
**If metrics good:** Consider Phase 3 ✅

### Parameter Tuning

If results are poor, adjust:

```bash
# More conservative
RISK_PERCENTAGE=1           # Reduce from 2% to 1%
MAX_POSITION_SIZE=50        # Reduce from 100
STOP_LOSS_MULTIPLIER=0.95   # Tighter stop loss

# More aggressive (risky!)
RISK_PERCENTAGE=3
MAX_POSITION_SIZE=200
STOP_LOSS_MULTIPLIER=1.05   # Wider stop loss
```

Restart and test for another week after changes.

---

## Phase 3: Live Trading - Small Positions (Week 3)

### ⚠️ Prerequisites

**Do NOT proceed unless:**
- ✅ 2+ weeks successful paper trading
- ✅ Win rate > 55%
- ✅ Positive total PnL in paper trading
- ✅ Understand all risks
- ✅ Can afford to lose entire trading capital
- ✅ Exchange security configured (2FA, IP whitelist, withdrawal whitelist)

### Security Setup

```bash
# 1. Binance Security Checklist
# □ Enable 2FA (Google Authenticator)
# □ Create API key with trading enabled
# □ Add IP whitelist (your server IP only)
# □ Enable withdrawal whitelist
# □ Set up anti-phishing code
# □ Enable device management

# 2. Test with minimal funds
# Transfer ONLY $100-500 to exchange
# Never trade with money you can't afford to lose
```

### Configuration for Live Trading

```bash
# Edit .env - START VERY SMALL
nano .env

PAPER_TRADING=false              # ⚠️ LIVE MODE
MAX_POSITION_SIZE=10             # $10 per trade (tiny!)
RISK_PERCENTAGE=1                # 1% risk only
EXCHANGE_API_KEY=live_key        # Trading-enabled key
EXCHANGE_API_SECRET=live_secret
```

### Enable Live Trading

```bash
# 1. Backup database first!
docker-compose exec postgres pg_dump -U whale_trader whale_trader > backup_before_live.sql

# 2. Restart with live mode
docker-compose restart trading-bot

# 3. WATCH CONSTANTLY
docker-compose logs -f trading-bot
```

### First Week Live Trading

**Day 1:**
- Monitor every trade in real-time
- Check exchange balance before/after
- Verify orders appear on exchange
- Confirm notifications working

**Daily checklist:**
```bash
# Check balance on exchange (compare to bot's calculation)
# Review all trades
docker-compose exec postgres psql -U whale_trader -d whale_trader -c "
SELECT * FROM trades 
WHERE paper_trading = false 
AND opened_at > CURRENT_DATE;
"

# Check for errors
docker-compose logs trading-bot | grep ERROR

# Verify exchange order IDs match
# Login to Binance → Order History → Compare with database
```

**Week 1 evaluation:**
- If profitable: Slowly increase MAX_POSITION_SIZE by 50%
- If breaking even: Continue with same parameters
- If losing: STOP, return to paper trading, analyze

---

## Phase 4: Production Scale-Up (Month 2+)

Only after:
- ✅ 4+ weeks successful live trading
- ✅ Consistent profitability
- ✅ Stable system operation
- ✅ Full understanding of strategy

### Gradual Scale-Up

```bash
# Week 1-2: $10 per trade
MAX_POSITION_SIZE=10

# Week 3-4: $25 per trade
MAX_POSITION_SIZE=25

# Month 2: $50 per trade  
MAX_POSITION_SIZE=50

# Month 3+: $100+ per trade (based on capital)
MAX_POSITION_SIZE=100
```

**Never exceed 2-5% of trading capital per trade!**

---

## Troubleshooting Common Issues

### OCR Not Detecting Signals

```bash
# Check Android emulator
curl http://localhost:6080  # Should return HTML

# Check ADB connection
docker-compose exec ocr-service adb devices

# Manual screenshot test
docker-compose exec ocr-service adb shell screencap -p /sdcard/test.png
docker-compose exec ocr-service adb pull /sdcard/test.png /app/screenshots/
```

### Trading Bot Not Processing Signals

```bash
# Check Redis pub/sub
docker-compose exec redis redis-cli
> PUBSUB CHANNELS  # Should show whale:signals:new
> SUBSCRIBE whale:signals:new  # Listen for messages

# Check database for unprocessed signals
docker-compose exec postgres psql -U whale_trader -d whale_trader -c "
SELECT * FROM signals WHERE processed = false;
"
```

### Exchange Connection Failed

```bash
# Test API keys manually
docker-compose exec trading-bot node -e "
const ccxt = require('ccxt');
const exchange = new ccxt.binance({
  apiKey: process.env.EXCHANGE_API_KEY,
  secret: process.env.EXCHANGE_API_SECRET
});
exchange.fetchBalance().then(console.log).catch(console.error);
"
```

---

## Test Checklist Summary

### MOCK Mode (Day 1-3)
- [ ] All services start successfully
- [ ] OCR captures screenshots
- [ ] Signals parsed and stored
- [ ] Paper trades created
- [ ] Mock prices used
- [ ] No critical errors

### Paper Trading (Week 1-2)
- [ ] Exchange API connected
- [ ] Real prices fetched
- [ ] 20+ trades executed
- [ ] Win rate calculated
- [ ] PnL tracked accurately
- [ ] Performance meets goals

### Live Trading (Week 3+)
- [ ] Security configured
- [ ] Small position sizes
- [ ] Real orders on exchange
- [ ] Monitoring in place
- [ ] Profitable results

---

**Remember: Patience and testing save money. Never rush to live trading!**
