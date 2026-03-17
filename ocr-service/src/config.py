"""Configuration management for OCR service."""
import os
from typing import Optional
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings with validation."""
    
    # Database
    postgres_host: str = "postgres"
    postgres_db: str = "whale_trader"
    postgres_user: str = "whale_trader"
    postgres_password: str = "changeme"
    postgres_port: int = 5432
    
    # Redis
    redis_host: str = "redis"
    redis_port: int = 6379
    redis_db: int = 0
    
    # ADB Configuration
    adb_host: str = "android-emulator"
    adb_port: int = 5555
    
    # OCR Settings
    screenshot_interval: int = 30  # seconds
    screenshot_path: str = "/app/screenshots"
    tesseract_config: str = "--psm 6 --oem 3"
    
    # Logging
    log_level: str = "INFO"
    
    # Signal parsing
    min_confidence: float = 0.7
    max_retries: int = 3
    
    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings()
