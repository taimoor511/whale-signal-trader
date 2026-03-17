-- Initialize database schema for whale-signal-trader

-- Create signals table
CREATE TABLE IF NOT EXISTS signals (
    id SERIAL PRIMARY KEY,
    signal_id VARCHAR(100) UNIQUE NOT NULL,
    symbol VARCHAR(20) NOT NULL,
    current_price DECIMAL(20, 10) NOT NULL,
    stop_loss DECIMAL(20, 10) NOT NULL,
    targets JSONB NOT NULL,
    confidence_score FLOAT DEFAULT 1.0,
    screenshot_path TEXT,
    raw_text TEXT,
    processed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indices for signals
CREATE INDEX IF NOT EXISTS idx_signals_symbol ON signals(symbol);
CREATE INDEX IF NOT EXISTS idx_signals_created_at ON signals(created_at);
CREATE INDEX IF NOT EXISTS idx_signals_processed ON signals(processed);
CREATE INDEX IF NOT EXISTS idx_signals_signal_id ON signals(signal_id);

-- Create trades table
CREATE TABLE IF NOT EXISTS trades (
    id SERIAL PRIMARY KEY,
    signal_id VARCHAR(100) REFERENCES signals(signal_id),
    symbol VARCHAR(20) NOT NULL,
    side VARCHAR(10) NOT NULL,
    entry_price DECIMAL(20, 10),
    quantity DECIMAL(20, 10),
    stop_loss DECIMAL(20, 10),
    targets JSONB,
    current_target INT DEFAULT 1,
    status VARCHAR(20) DEFAULT 'open',
    pnl DECIMAL(20, 10),
    pnl_percentage DECIMAL(10, 4),
    paper_trading BOOLEAN DEFAULT TRUE,
    exchange_order_id VARCHAR(100),
    error_message TEXT,
    opened_at TIMESTAMP DEFAULT NOW(),
    closed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indices for trades
CREATE INDEX IF NOT EXISTS idx_trades_signal_id ON trades(signal_id);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trades(symbol);
CREATE INDEX IF NOT EXISTS idx_trades_status ON trades(status);
CREATE INDEX IF NOT EXISTS idx_trades_opened_at ON trades(opened_at);
CREATE INDEX IF NOT EXISTS idx_trades_paper_trading ON trades(paper_trading);

-- Create view for trade statistics
CREATE OR REPLACE VIEW trade_statistics AS
SELECT
    COUNT(*) as total_trades,
    COUNT(*) FILTER (WHERE status = 'open') as open_trades,
    COUNT(*) FILTER (WHERE status = 'closed') as closed_trades,
    COUNT(*) FILTER (WHERE status = 'closed' AND pnl > 0) as winning_trades,
    COUNT(*) FILTER (WHERE status = 'closed' AND pnl < 0) as losing_trades,
    COALESCE(SUM(pnl) FILTER (WHERE status = 'closed'), 0) as total_pnl,
    COALESCE(AVG(pnl_percentage) FILTER (WHERE status = 'closed'), 0) as avg_pnl_percentage,
    COALESCE(MAX(pnl) FILTER (WHERE status = 'closed'), 0) as max_profit,
    COALESCE(MIN(pnl) FILTER (WHERE status = 'closed'), 0) as max_loss,
    COUNT(DISTINCT symbol) as unique_symbols
FROM trades;

-- Insert initial data
INSERT INTO signals (signal_id, symbol, current_price, stop_loss, targets, processed)
VALUES ('INIT_000', 'BTCUSDT', 50000, 49000, '[]', TRUE)
ON CONFLICT (signal_id) DO NOTHING;

-- Grant permissions (adjust as needed)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO whale_trader;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO whale_trader;
