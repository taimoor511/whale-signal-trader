"""ADB client for Android emulator interaction."""
import asyncio
import subprocess
from pathlib import Path
from typing import Optional
from logger import get_logger
from config import settings

logger = get_logger(__name__)


class ADBClient:
    """Manages ADB connection and screenshot capture."""
    
    def __init__(self):
        self.host = settings.adb_host
        self.port = settings.adb_port
        self.device_id = f"{self.host}:{self.port}"
        self.connected = False
    
    async def connect(self) -> bool:
        """Connect to Android emulator via ADB."""
        try:
            # Ensure ADB server is running
            await self._run_command(["adb", "start-server"])
            
            # Connect to emulator
            result = await self._run_command([
                "adb", "connect", self.device_id
            ])
            
            if "connected" in result.lower() or "already connected" in result.lower():
                self.connected = True
                logger.info("adb_connected", device=self.device_id)
                return True
            
            logger.error("adb_connection_failed", device=self.device_id, output=result)
            return False
            
        except Exception as e:
            logger.error("adb_connect_error", error=str(e), device=self.device_id)
            return False
    
    async def disconnect(self):
        """Disconnect from Android emulator."""
        try:
            await self._run_command(["adb", "disconnect", self.device_id])
            self.connected = False
            logger.info("adb_disconnected", device=self.device_id)
        except Exception as e:
            logger.error("adb_disconnect_error", error=str(e))
    
    async def take_screenshot(self, output_path: str) -> Optional[str]:
        """
        Take screenshot from Android device.
        
        Args:
            output_path: Local path to save screenshot
            
        Returns:
            Path to saved screenshot or None if failed
        """
        if not self.connected:
            if not await self.connect():
                return None
        
        try:
            # Take screenshot on device
            device_path = "/sdcard/whale_signal.png"
            
            result = await self._run_command([
                "adb", "-s", self.device_id,
                "shell", "screencap", "-p", device_path
            ])
            
            if result and "error" in result.lower():
                logger.error("screenshot_capture_failed", output=result)
                return None
            
            # Pull screenshot to local filesystem
            await self._run_command([
                "adb", "-s", self.device_id,
                "pull", device_path, output_path
            ])
            
            # Verify file exists
            if Path(output_path).exists():
                logger.info("screenshot_captured", path=output_path)
                
                # Clean up device screenshot
                await self._run_command([
                    "adb", "-s", self.device_id,
                    "shell", "rm", device_path
                ])
                
                return output_path
            
            logger.error("screenshot_file_not_found", path=output_path)
            return None
            
        except Exception as e:
            logger.error("screenshot_error", error=str(e), path=output_path)
            return None
    
    async def tap_screen(self, x: int, y: int) -> bool:
        """Simulate screen tap at coordinates."""
        try:
            await self._run_command([
                "adb", "-s", self.device_id,
                "shell", "input", "tap", str(x), str(y)
            ])
            logger.debug("screen_tap", x=x, y=y)
            return True
        except Exception as e:
            logger.error("screen_tap_error", error=str(e), x=x, y=y)
            return False
    
    async def open_app(self, package_name: str) -> bool:
        """Open Android app by package name."""
        try:
            # Launch app
            await self._run_command([
                "adb", "-s", self.device_id,
                "shell", "monkey", "-p", package_name, "-c",
                "android.intent.category.LAUNCHER", "1"
            ])
            
            logger.info("app_opened", package=package_name)
            await asyncio.sleep(3)  # Wait for app to open
            return True
            
        except Exception as e:
            logger.error("app_open_error", error=str(e), package=package_name)
            return False
    
    async def _run_command(self, cmd: list) -> str:
        """Execute ADB command and return output."""
        try:
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()
            
            if stderr and process.returncode != 0:
                logger.warning("adb_command_stderr", cmd=" ".join(cmd), stderr=stderr.decode())
            
            return stdout.decode().strip()
            
        except Exception as e:
            logger.error("adb_command_error", cmd=" ".join(cmd), error=str(e))
            raise
