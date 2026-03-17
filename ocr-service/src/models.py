"""Data models for trading signals."""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, validator
from decimal import Decimal


class Target(BaseModel):
    """Individual price target."""
    number: int = Field(..., ge=1, le=5)
    price: Decimal
    percentage: Optional[Decimal] = None
    hit: bool = False
    hit_at: Optional[datetime] = None


class TradingSignal(BaseModel):
    """Complete trading signal parsed from screenshot."""
    
    # Signal identification
    signal_id: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    
    # Market data
    symbol: str = Field(..., min_length=3)  # e.g., HBARUSDT
    current_price: Decimal
    
    # Targets
    targets: List[Target] = Field(..., min_items=1, max_items=5)
    
    # Risk management
    stop_loss: Decimal
    
    # Metadata
    confidence_score: float = Field(default=1.0, ge=0.0, le=1.0)
    screenshot_path: Optional[str] = None
    raw_text: Optional[str] = None
    
    # Status
    processed: bool = False
    processed_at: Optional[datetime] = None
    error_message: Optional[str] = None
    
    @validator('symbol')
    def validate_symbol(cls, v):
        """Ensure symbol is uppercase and valid format."""
        v = v.upper().strip()
        if not v.endswith('USDT') and not v.endswith('BUSD'):
            raise ValueError(f"Symbol must end with USDT or BUSD: {v}")
        return v
    
    @validator('stop_loss')
    def validate_stop_loss(cls, v, values):
        """Ensure stop loss is below current price."""
        if 'current_price' in values and v >= values['current_price']:
            raise ValueError("Stop loss must be below current price")
        return v
    
    @validator('targets')
    def validate_targets(cls, v, values):
        """Ensure targets are in ascending order."""
        if not v:
            raise ValueError("At least one target is required")
        
        current_price = values.get('current_price')
        if current_price:
            for target in v:
                if target.price <= current_price:
                    raise ValueError(f"Target {target.number} price must be above current price")
        
        # Check ascending order
        prices = [t.price for t in v]
        if prices != sorted(prices):
            raise ValueError("Targets must be in ascending price order")
        
        return v
    
    class Config:
        json_encoders = {
            Decimal: str,
            datetime: lambda v: v.isoformat()
        }


class SignalStats(BaseModel):
    """Statistics for signal processing."""
    total_signals: int = 0
    successful_parses: int = 0
    failed_parses: int = 0
    average_confidence: float = 0.0
    last_signal_time: Optional[datetime] = None
