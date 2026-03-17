"""Main entry point for OCR service."""
import asyncio
import signal
import sys
from pathlib import Path
from datetime import datetime
from config import settings
from logger import get_logger
from adb_client import ADBClient
from ocr_parser import OCRParser
from database import Database
from redis_client import RedisClient

logger = get_logger(__name__)


class OCRService:
    """Main OCR service orchestrator."""
    
    def __init__(self):
        self.adb_client = ADBClient()
        self.ocr_parser = OCRParser()
        self.database = Database()
        self.redis_client = RedisClient()
        self.running = False
        self.screenshot_count = 0
    
    async def start(self):
        """Start the OCR service."""
        logger.info("ocr_service_starting")
        
        try:
            # Initialize connections
            self.database.connect()
            await self.redis_client.connect()
            
            # Create screenshot directory
            Path(settings.screenshot_path).mkdir(parents=True, exist_ok=True)
            
            # Connect to Android emulator
            connected = await self.adb_client.connect()
            if not connected:
                logger.warning("adb_not_connected_retrying")
                await asyncio.sleep(10)
                connected = await self.adb_client.connect()
            
            if not connected:
                logger.error("adb_connection_failed_fatal")
                # Continue anyway, will retry on each screenshot attempt
            
            self.running = True
            logger.info("ocr_service_started")
            
            # Start main loop
            await self.main_loop()
            
        except Exception as e:
            logger.error("ocr_service_start_error", error=str(e))
            raise
    
    async def stop(self):
        """Stop the OCR service gracefully."""
        logger.info("ocr_service_stopping")
        self.running = False
        
        await self.adb_client.disconnect()
        await self.redis_client.disconnect()
        self.database.disconnect()
        
        logger.info("ocr_service_stopped")
    
    async def main_loop(self):
        """Main processing loop."""
        retry_count = 0
        max_retries = settings.max_retries
        
        while self.running:
            try:
                # Take screenshot
                timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
                screenshot_path = f"{settings.screenshot_path}/signal_{timestamp}.png"
                
                logger.debug("taking_screenshot", path=screenshot_path)
                
                captured = await self.adb_client.take_screenshot(screenshot_path)
                
                if captured:
                    self.screenshot_count += 1
                    logger.info("screenshot_captured", count=self.screenshot_count)
                    
                    # Parse screenshot
                    signal = await self.ocr_parser.parse_screenshot(captured)
                    
                    if signal:
                        # Save to database
                        signal_id = await self.database.save_signal(signal)
                        
                        if signal_id:
                            # Publish to Redis for trading bot
                            await self.redis_client.publish_signal(signal)
                            retry_count = 0  # Reset retry count on success
                        else:
                            logger.error("signal_save_failed", symbol=signal.symbol)
                    else:
                        logger.debug("no_signal_parsed", screenshot=captured)
                else:
                    retry_count += 1
                    logger.warning("screenshot_failed", retry=retry_count)
                    
                    if retry_count >= max_retries:
                        logger.error("max_retries_reached_reconnecting")
                        await self.adb_client.disconnect()
                        await asyncio.sleep(5)
                        await self.adb_client.connect()
                        retry_count = 0
                
                # Update service status
                await self.redis_client.set_status(
                    "ocr:service:status",
                    f"active:{self.screenshot_count}",
                    ttl=settings.screenshot_interval * 2
                )
                
                # Wait before next screenshot
                await asyncio.sleep(settings.screenshot_interval)
                
            except Exception as e:
                logger.error("main_loop_error", error=str(e))
                retry_count += 1
                
                if retry_count >= max_retries:
                    logger.error("too_many_errors_pausing")
                    await asyncio.sleep(60)  # Pause for a minute
                    retry_count = 0
                else:
                    await asyncio.sleep(10)


async def main():
    """Main entry point."""
    service = OCRService()
    
    # Setup signal handlers for graceful shutdown
    loop = asyncio.get_event_loop()
    
    def handle_shutdown(sig):
        logger.info("shutdown_signal_received", signal=sig)
        asyncio.create_task(service.stop())
    
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, lambda s=sig: handle_shutdown(s))
    
    try:
        await service.start()
    except KeyboardInterrupt:
        logger.info("keyboard_interrupt")
    except Exception as e:
        logger.error("fatal_error", error=str(e))
        sys.exit(1)
    finally:
        await service.stop()


if __name__ == "__main__":
    asyncio.run(main())
