#!/bin/bash
set -e

echo "🐋 Whale Signal Trader - Quick Start (Paper Trading)"
echo "===================================================="
echo ""
echo "This will start the bot in MOCK mode (no API keys needed)"
echo "Perfect for testing OCR and signal parsing!"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker not found. Please install Docker first.${NC}"
    echo "   Visit: https://docs.docker.com/get-docker/"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose not found. Please install Docker Compose first.${NC}"
    echo "   Visit: https://docs.docker.com/compose/install/"
    exit 1
fi

echo -e "${GREEN}✅ Docker and Docker Compose found${NC}"
echo ""

# Check .env file
if [ ! -f .env ]; then
    echo -e "${YELLOW}⚠️  .env file not found. Creating from template...${NC}"
    cp .env.example .env
    
    echo ""
    echo -e "${BLUE}📝 Quick Configuration:${NC}"
    echo ""
    read -p "Enter a secure database password (or press Enter for default): " db_password
    
    if [ -n "$db_password" ]; then
        # Update password in .env
        if [[ "$OSTYPE" == "darwin"* ]]; then
            # macOS
            sed -i '' "s/POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$db_password/" .env
        else
            # Linux
            sed -i "s/POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$db_password/" .env
        fi
        echo -e "${GREEN}✅ Database password updated${NC}"
    else
        echo -e "${YELLOW}⚠️  Using default password (change it in .env for production!)${NC}"
    fi
    
    echo ""
    echo -e "${GREEN}✅ Configuration ready!${NC}"
    echo -e "${YELLOW}   Note: Running in MOCK mode (no exchange API keys needed)${NC}"
    echo -e "${YELLOW}   To use real prices later, add API keys to .env${NC}"
    echo ""
else
    echo -e "${GREEN}✅ .env file found${NC}"
fi

echo "🔨 Building Docker images..."
docker-compose build

echo ""
echo "🚀 Starting services..."
docker-compose up -d

echo ""
echo "⏳ Waiting for services to be healthy..."
sleep 10

echo ""
echo "📊 Service Status:"
docker-compose ps

echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   🎉 Whale Signal Trader is Running! (MOCK Mode)         ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}📍 Access Points:${NC}"
echo "   • Android Emulator:  http://localhost:6080"
echo "   • Grafana Dashboard: http://localhost:3000 (admin/admin)"
echo "   • Prometheus:        http://localhost:9090"
echo ""
echo -e "${BLUE}📝 Next Steps:${NC}"
echo ""
echo "   ${YELLOW}1.${NC} Setup Android App:"
echo "      • Visit: http://localhost:6080"
echo "      • Install 'Whale Crypto Signals' app"
echo "      • Keep app open on signals screen"
echo ""
echo "   ${YELLOW}2.${NC} Monitor Signal Detection:"
echo "      docker-compose logs -f ocr-service | grep signal_parsed"
echo ""
echo "   ${YELLOW}3.${NC} Watch Paper Trades:"
echo "      docker-compose logs -f trading-bot | grep Trade"
echo ""
echo "   ${YELLOW}4.${NC} Check Database:"
echo "      docker-compose exec postgres psql -U whale_trader -d whale_trader"
echo "      SELECT * FROM signals ORDER BY created_at DESC LIMIT 5;"
echo ""
echo -e "${BLUE}⚙️  Current Mode:${NC}"
echo "   • 📝 MOCK MODE (simulated prices, no API keys needed)"
echo "   • 💰 Paper Trading ($10,000 virtual balance)"
echo "   • ✅ Zero financial risk - perfect for testing!"
echo ""
echo -e "${YELLOW}📊 Testing Phases:${NC}"
echo "   Phase 1: MOCK Mode     ← You are here!"
echo "   Phase 2: Paper Trading (add API keys for real prices)"
echo "   Phase 3: Live Trading  (only after 2+ weeks paper trading!)"
echo ""
echo -e "${GREEN}📖 Documentation:${NC}"
echo "   • Full guide:    README.md"
echo "   • Testing guide: TESTING.md"
echo ""
echo -e "${RED}⚠️  IMPORTANT:${NC}"
echo "   • This is MOCK mode - prices are simulated"
echo "   • Add exchange API keys to .env for real market prices"
echo "   • NEVER enable live trading without extensive paper trading!"
echo ""
echo "Press Ctrl+C to stop viewing logs, services will keep running in background"
echo ""
echo "Showing live logs (Ctrl+C to exit)..."
sleep 3
docker-compose logs -f
