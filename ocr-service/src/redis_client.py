"""Redis client for pub/sub messaging."""
import json
import redis.asyncio as aioredis
from typing import Optional
from models import TradingSignal
from logger import get_logger
from config import settings

logger = get_logger(__name__)


class RedisClient:
    """Redis pub/sub client for inter-service communication."""
    
    SIGNAL_CHANNEL = "whale:signals:new"
    
    def __init__(self):
        self.redis: Optional[aioredis.Redis] = None
    
    async def connect(self):
        """Connect to Redis."""
        try:
            self.redis = await aioredis.from_url(
                f"redis://{settings.redis_host}:{settings.redis_port}/{settings.redis_db}",
                encoding="utf-8",
                decode_responses=True
            )
            
            # Test connection
            await self.redis.ping()
            logger.info("redis_connected", host=settings.redis_host)
            
        except Exception as e:
            logger.error("redis_connection_error", error=str(e))
            raise
    
    async def disconnect(self):
        """Disconnect from Redis."""
        if self.redis:
            await self.redis.close()
            logger.info("redis_disconnected")
    
    async def publish_signal(self, signal: TradingSignal) -> bool:
        """
        Publish new signal to Redis channel.
        
        Args:
            signal: TradingSignal to publish
            
        Returns:
            True if published successfully
        """
        try:
            # Serialize signal to JSON
            signal_data = signal.dict()
            
            # Convert Decimal to string for JSON serialization
            signal_json = json.dumps(signal_data, default=str)
            
            # Publish to channel
            subscribers = await self.redis.publish(
                self.SIGNAL_CHANNEL,
                signal_json
            )
            
            logger.info(
                "signal_published",
                signal_id=signal.signal_id,
                symbol=signal.symbol,
                subscribers=subscribers
            )
            
            return True
            
        except Exception as e:
            logger.error("signal_publish_error", error=str(e), signal_id=signal.signal_id)
            return False
    
    async def set_status(self, key: str, value: str, ttl: int = 300):
        """Set status key with TTL."""
        try:
            await self.redis.setex(key, ttl, value)
        except Exception as e:
            logger.error("redis_set_error", error=str(e), key=key)
    
    async def get_status(self, key: str) -> Optional[str]:
        """Get status key value."""
        try:
            return await self.redis.get(key)
        except Exception as e:
            logger.error("redis_get_error", error=str(e), key=key)
            return None
