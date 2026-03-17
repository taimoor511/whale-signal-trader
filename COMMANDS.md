# Useful Commands Reference

Quick reference for common operations.

## 🚀 Starting & Stopping

```bash
# Quick start (interactive)
./scripts/quickstart.sh

# Start all services
docker-compose up -d

# Stop all services (keeps data)
docker-compose down

# Stop and remove all data (fresh start)
docker-compose down -v

# Restart specific service
docker-compose restart trading-bot
docker-compose restart ocr-service

# View status
docker-compose ps

# Resource usage
docker stats
```

## 📊 Monitoring & Logs

```bash
# All logs (real-time)
docker-compose logs -f

# Specific service
docker-compose logs -f trading-bot
docker-compose logs -f ocr-service
docker-compose logs -f postgres

# Last 100 lines
docker-compose logs --tail=100 trading-bot

# Filter by level
docker-compose logs trading-bot | grep ERROR
docker-compose logs trading-bot | grep WARN

# Since timestamp
docker-compose logs --since 2h trading-bot  # Last 2 hours
docker-compose logs --since 2026-03-17T10:00:00 trading-bot
```

## 💾 Database Operations

```bash
# Connect to database
docker-compose exec postgres psql -U whale_trader -d whale_trader

# Quick queries (one-liners)
docker-compose exec postgres psql -U whale_trader -d whale_trader -c "SELECT * FROM signals ORDER BY created_at DESC LIMIT 5;"

docker-compose exec postgres psql -U whale_trader -d whale_trader -c "SELECT * FROM trades ORDER BY opened_at DESC LIMIT 5;"

docker-compose exec postgres psql -U whale_trader -d whale_trader -c "SELECT * FROM trade_statistics;"

# Backup database
docker-compose exec postgres pg_dump -U whale_trader whale_trader > backup_$(date +%Y%m%d).sql

# Restore database
cat backup_20260317.sql | docker-compose exec -T postgres psql -U whale_trader -d whale_trader

# Reset database (⚠️ deletes all data!)
docker-compose down -v
docker-compose up -d
```

## 🔍 Debugging

```bash
# Enter service container
docker-compose exec trading-bot sh
docker-compose exec ocr-service bash

# Check environment variables
docker-compose exec trading-bot env | grep EXCHANGE
docker-compose exec trading-bot env | grep PAPER

# Test exchange connection
docker-compose exec trading-bot node -e "
const ccxt = require('ccxt');
console.log('CCXT version:', ccxt.version);
console.log('Supported exchanges:', Object.keys(ccxt).filter(k => !k.startsWith('_')).slice(0, 10));
"

# Test Redis
docker-compose exec redis redis-cli ping
docker-compose exec redis redis-cli info

# Test ADB connection
docker-compose exec ocr-service adb devices
docker-compose exec ocr-service adb shell "echo 'ADB works!'"

# Manual screenshot
docker-compose exec ocr-service adb shell screencap -p /sdcard/test.png
docker-compose exec ocr-service adb pull /sdcard/test.png /app/screenshots/manual_test.png
```

## 📱 Android Emulator

```bash
# Access via browser
# http://localhost:6080

# ADB commands
docker-compose exec ocr-service adb devices
docker-compose exec ocr-service adb shell pm list packages | grep whale
docker-compose exec ocr-service adb shell input tap 500 500  # Tap screen
docker-compose exec ocr-service adb shell input swipe 300 1000 300 300  # Swipe up

# Install APK
docker-compose exec ocr-service adb install /path/to/whale-signals.apk

# Take screenshot
docker-compose exec ocr-service adb shell screencap -p /sdcard/screen.png
docker-compose exec ocr-service adb pull /sdcard/screen.png ./screenshots/
```

## 📈 Performance Queries

```bash
# Overall statistics
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
SELECT 
    total_trades,
    winning_trades,
    losing_trades,
    ROUND(100.0 * winning_trades / NULLIF(total_trades, 0), 2) as win_rate_pct,
    ROUND(total_pnl::numeric, 2) as total_pnl,
    ROUND(avg_pnl_percentage::numeric, 2) as avg_return_pct
FROM trade_statistics;
EOF

# Performance by symbol
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
SELECT 
    symbol,
    COUNT(*) as trades,
    COUNT(*) FILTER (WHERE pnl > 0) as wins,
    COUNT(*) FILTER (WHERE pnl < 0) as losses,
    ROUND(SUM(pnl)::numeric, 2) as total_pnl,
    ROUND(AVG(pnl_percentage)::numeric, 2) as avg_return
FROM trades 
WHERE status = 'closed'
GROUP BY symbol
ORDER BY total_pnl DESC;
EOF

# Recent trades
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
SELECT 
    id,
    symbol,
    entry_price,
    quantity,
    status,
    pnl,
    pnl_percentage,
    opened_at
FROM trades 
ORDER BY opened_at DESC 
LIMIT 10;
EOF

# Today's performance
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
SELECT 
    COUNT(*) as trades_today,
    COUNT(*) FILTER (WHERE status = 'closed') as closed,
    COUNT(*) FILTER (WHERE status = 'open') as open,
    ROUND(SUM(COALESCE(pnl, 0))::numeric, 2) as total_pnl
FROM trades 
WHERE opened_at > CURRENT_DATE;
EOF
```

## 🧪 Testing Commands

```bash
# Inject test signal
docker-compose exec postgres psql -U whale_trader -d whale_trader << EOF
INSERT INTO signals (signal_id, symbol, current_price, stop_loss, targets, processed)
VALUES (
    'TEST_$(date +%s)',
    'BTCUSDT',
    67000.00,
    65000.00,
    '[{"number":1, "price":"68000", "percentage":"1.49", "hit":false}]'::jsonb,
    false
);
EOF

# Publish test signal to Redis
docker-compose exec redis redis-cli PUBLISH whale:signals:new '{
  "signal_id": "TEST_MANUAL",
  "symbol": "BTCUSDT",
  "current_price": "67000",
  "stop_loss": "65000",
  "targets": [{"number":1, "price":"68000", "percentage":"1.49"}],
  "confidence_score": 1.0,
  "timestamp": "2026-03-17T20:00:00Z"
}'

# Check Redis subscription
docker-compose exec redis redis-cli
> PUBSUB CHANNELS
> SUBSCRIBE whale:signals:new
> (Ctrl+C to exit)

# Test OCR parsing (if you have test images)
docker-compose exec ocr-service python -c "
from src.ocr_parser import OCRParser
parser = OCRParser()
result = parser.parse_screenshot('/app/screenshots/test.png')
print(result)
"
```

## 🔧 Configuration Changes

```bash
# Edit environment variables
nano .env

# Apply changes (restart required)
docker-compose down
docker-compose up -d

# Or restart specific service
docker-compose restart trading-bot

# View current config
docker-compose config

# Validate docker-compose.yml
docker-compose config --quiet && echo "✅ Valid" || echo "❌ Invalid"
```

## 🧹 Maintenance

```bash
# Clean old logs (run weekly)
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
DELETE FROM signals WHERE created_at < NOW() - INTERVAL '30 days';
EOF

# Clean old screenshots
find ocr-service/screenshots -mtime +7 -delete

# Docker cleanup
docker system prune -a  # ⚠️ Removes all unused Docker data
docker volume prune     # ⚠️ Removes unused volumes

# View disk usage
docker system df
docker-compose exec postgres du -sh /var/lib/postgresql/data
```

## 📊 Grafana & Prometheus

```bash
# Access Grafana
# http://localhost:3000 (admin/admin or password from .env)

# Access Prometheus
# http://localhost:9090

# Prometheus queries (in UI)
# up{job="trading-bot"}
# rate(trades_total[5m])

# Restart monitoring
docker-compose restart prometheus grafana
```

## 🚨 Emergency Stop

```bash
# Stop trading immediately (keeps data)
docker-compose stop trading-bot

# Stop everything
docker-compose down

# Stop and remove EVERYTHING (⚠️ data loss!)
docker-compose down -v
rm -rf postgres_data/ redis_data/ grafana_data/
```

## 📤 Export Data

```bash
# Export all trades to CSV
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
\copy (SELECT * FROM trades ORDER BY opened_at DESC) TO '/tmp/trades.csv' CSV HEADER;
EOF
docker-compose cp postgres:/tmp/trades.csv ./exports/trades_$(date +%Y%m%d).csv

# Export signals to CSV
docker-compose exec postgres psql -U whale_trader -d whale_trader << 'EOF'
\copy (SELECT * FROM signals ORDER BY created_at DESC) TO '/tmp/signals.csv' CSV HEADER;
EOF
docker-compose cp postgres:/tmp/signals.csv ./exports/signals_$(date +%Y%m%d).csv
```

## 🔐 Security Check

```bash
# Check for exposed secrets
grep -r "API_KEY\|SECRET" .env
grep -r "password" docker-compose.yml

# Verify .env is gitignored
git status --ignored | grep .env

# Check open ports
docker-compose ps
netstat -tuln | grep LISTEN

# Verify API key permissions (Binance example)
# Should show ONLY "Enable Reading" if paper trading
# Check in Binance UI: API Management → API Key details
```

---

## 💡 Pro Tips

```bash
# Watch trade execution in real-time
watch -n 1 'docker-compose exec postgres psql -U whale_trader -d whale_trader -c "SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status='\''open'\'') as open FROM trades;"'

# Monitor balance changes
watch -n 5 'docker-compose logs trading-bot | grep "balance" | tail -5'

# Auto-restart on crashes
docker-compose up -d --restart=always

# View container resource usage
docker stats $(docker-compose ps -q)
```

---

**Bookmark this file for quick reference!**
