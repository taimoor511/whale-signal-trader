"""Database operations for signal storage."""
import asyncio
from typing import Optional, List
import psycopg2
from psycopg2.extras import RealDictCursor, Json
from contextlib import asynccontextmanager
from models import TradingSignal
from logger import get_logger
from config import settings

logger = get_logger(__name__)


class Database:
    """PostgreSQL database operations."""
    
    def __init__(self):
        self.conn_params = {
            'host': settings.postgres_host,
            'port': settings.postgres_port,
            'database': settings.postgres_db,
            'user': settings.postgres_user,
            'password': settings.postgres_password
        }
        self.conn = None
    
    def connect(self):
        """Establish database connection."""
        try:
            self.conn = psycopg2.connect(**self.conn_params)
            logger.info("database_connected", host=settings.postgres_host)
            self._init_schema()
        except Exception as e:
            logger.error("database_connection_error", error=str(e))
            raise
    
    def disconnect(self):
        """Close database connection."""
        if self.conn:
            self.conn.close()
            logger.info("database_disconnected")
    
    def _init_schema(self):
        """Initialize database schema if not exists."""
        with self.conn.cursor() as cur:
            # Signals table
            cur.execute("""
                CREATE TABLE IF NOT EXISTS signals (
                    id SERIAL PRIMARY KEY,
                    signal_id VARCHAR(100) UNIQUE,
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
                
                CREATE INDEX IF NOT EXISTS idx_signals_symbol ON signals(symbol);
                CREATE INDEX IF NOT EXISTS idx_signals_created_at ON signals(created_at);
                CREATE INDEX IF NOT EXISTS idx_signals_processed ON signals(processed);
            """)
            
            # Trades table
            cur.execute("""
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
                
                CREATE INDEX IF NOT EXISTS idx_trades_signal_id ON trades(signal_id);
                CREATE INDEX IF NOT EXISTS idx_trades_symbol ON trades(symbol);
                CREATE INDEX IF NOT EXISTS idx_trades_status ON trades(status);
                CREATE INDEX IF NOT EXISTS idx_trades_opened_at ON trades(opened_at);
            """)
            
            self.conn.commit()
            logger.info("database_schema_initialized")
    
    async def save_signal(self, signal: TradingSignal) -> Optional[str]:
        """
        Save trading signal to database.
        
        Args:
            signal: TradingSignal object
            
        Returns:
            signal_id if successful, None otherwise
        """
        try:
            # Generate signal ID if not exists
            if not signal.signal_id:
                signal.signal_id = f"{signal.symbol}_{int(signal.timestamp.timestamp())}"
            
            with self.conn.cursor() as cur:
                # Convert targets to JSON
                targets_json = [t.dict() for t in signal.targets]
                
                cur.execute("""
                    INSERT INTO signals (
                        signal_id, symbol, current_price, stop_loss, targets,
                        confidence_score, screenshot_path, raw_text, processed
                    ) VALUES (
                        %s, %s, %s, %s, %s, %s, %s, %s, %s
                    )
                    ON CONFLICT (signal_id) DO UPDATE SET
                        updated_at = NOW()
                    RETURNING signal_id
                """, (
                    signal.signal_id,
                    signal.symbol,
                    float(signal.current_price),
                    float(signal.stop_loss),
                    Json(targets_json),
                    signal.confidence_score,
                    signal.screenshot_path,
                    signal.raw_text,
                    signal.processed
                ))
                
                result = cur.fetchone()
                self.conn.commit()
                
                logger.info("signal_saved", signal_id=signal.signal_id, symbol=signal.symbol)
                return result[0] if result else None
                
        except Exception as e:
            self.conn.rollback()
            logger.error("signal_save_error", error=str(e), signal_id=signal.signal_id)
            return None
    
    async def get_unprocessed_signals(self, limit: int = 10) -> List[dict]:
        """Get unprocessed signals from database."""
        try:
            with self.conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT * FROM signals
                    WHERE processed = FALSE
                    ORDER BY created_at ASC
                    LIMIT %s
                """, (limit,))
                
                signals = cur.fetchall()
                return [dict(s) for s in signals]
                
        except Exception as e:
            logger.error("get_unprocessed_signals_error", error=str(e))
            return []
    
    async def mark_signal_processed(self, signal_id: str, error: Optional[str] = None):
        """Mark signal as processed."""
        try:
            with self.conn.cursor() as cur:
                cur.execute("""
                    UPDATE signals
                    SET processed = TRUE,
                        processed_at = NOW(),
                        error_message = %s,
                        updated_at = NOW()
                    WHERE signal_id = %s
                """, (error, signal_id))
                
                self.conn.commit()
                logger.info("signal_marked_processed", signal_id=signal_id, error=error)
                
        except Exception as e:
            self.conn.rollback()
            logger.error("mark_processed_error", error=str(e), signal_id=signal_id)
