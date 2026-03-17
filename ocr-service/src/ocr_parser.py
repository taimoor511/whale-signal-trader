"""OCR parsing and signal extraction."""
import re
from datetime import datetime
from decimal import Decimal
from typing import Optional, List
import cv2
import numpy as np
import pytesseract
from PIL import Image
from models import TradingSignal, Target
from logger import get_logger
from config import settings

logger = get_logger(__name__)


class OCRParser:
    """Parse trading signals from screenshots using OCR."""
    
    def __init__(self):
        self.tesseract_config = settings.tesseract_config
        self.min_confidence = settings.min_confidence
    
    async def parse_screenshot(self, image_path: str) -> Optional[TradingSignal]:
        """
        Parse trading signal from screenshot.
        
        Args:
            image_path: Path to screenshot image
            
        Returns:
            TradingSignal object or None if parsing failed
        """
        try:
            # Preprocess image
            processed_image = self._preprocess_image(image_path)
            
            # Extract text using OCR
            raw_text = pytesseract.image_to_string(
                processed_image,
                config=self.tesseract_config
            )
            
            logger.debug("ocr_extracted_text", text=raw_text[:200])
            
            # Parse signal from text
            signal = self._parse_signal_text(raw_text)
            
            if signal:
                signal.screenshot_path = image_path
                signal.raw_text = raw_text
                logger.info(
                    "signal_parsed_successfully",
                    symbol=signal.symbol,
                    targets=len(signal.targets),
                    confidence=signal.confidence_score
                )
                return signal
            
            logger.warning("signal_parsing_failed", image_path=image_path)
            return None
            
        except Exception as e:
            logger.error("ocr_parsing_error", error=str(e), image_path=image_path)
            return None
    
    def _preprocess_image(self, image_path: str) -> np.ndarray:
        """
        Preprocess image for better OCR accuracy.
        
        Args:
            image_path: Path to input image
            
        Returns:
            Processed image as numpy array
        """
        # Read image
        img = cv2.imread(image_path)
        
        # Convert to grayscale
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        
        # Apply thresholding to preprocess the image
        gray = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
        
        # Noise removal
        gray = cv2.medianBlur(gray, 3)
        
        # Dilation to make text more prominent
        kernel = np.ones((1, 1), np.uint8)
        gray = cv2.dilate(gray, kernel, iterations=1)
        
        return gray
    
    def _parse_signal_text(self, text: str) -> Optional[TradingSignal]:
        """
        Parse signal from extracted text.
        
        Expected format:
        HBARUSDT
        Current Price: 0.09881
        Target 1: 0.10000 (1.20%)
        Target 2: 0.10500 (6.26%)
        ...
        Stop Loss: 0.09500
        """
        try:
            lines = text.strip().split('\n')
            
            # Extract symbol (first meaningful uppercase line)
            symbol = None
            for line in lines:
                match = re.search(r'([A-Z]{3,10}USDT|[A-Z]{3,10}BUSD)', line)
                if match:
                    symbol = match.group(1)
                    break
            
            if not symbol:
                logger.warning("symbol_not_found", text=text[:100])
                return None
            
            # Extract current price
            current_price = None
            current_price_pattern = r'(?:Current\s*Price|Price)[:\s]+(\d+\.?\d*)'
            for line in lines:
                match = re.search(current_price_pattern, line, re.IGNORECASE)
                if match:
                    current_price = Decimal(match.group(1))
                    break
            
            if not current_price:
                logger.warning("current_price_not_found", symbol=symbol)
                return None
            
            # Extract targets
            targets = []
            target_pattern = r'Target\s*(\d)[:\s]+(\d+\.?\d*)[\s\(]*(\d+\.?\d*)?%?\)?'
            
            for line in lines:
                match = re.search(target_pattern, line, re.IGNORECASE)
                if match:
                    target_num = int(match.group(1))
                    target_price = Decimal(match.group(2))
                    target_pct = Decimal(match.group(3)) if match.group(3) else None
                    
                    targets.append(Target(
                        number=target_num,
                        price=target_price,
                        percentage=target_pct
                    ))
            
            # Sort targets by number
            targets.sort(key=lambda t: t.number)
            
            if not targets:
                logger.warning("targets_not_found", symbol=symbol)
                return None
            
            # Extract stop loss
            stop_loss = None
            stop_loss_pattern = r'Stop\s*Loss[:\s]+(\d+\.?\d*)'
            for line in lines:
                match = re.search(stop_loss_pattern, line, re.IGNORECASE)
                if match:
                    stop_loss = Decimal(match.group(1))
                    break
            
            if not stop_loss:
                logger.warning("stop_loss_not_found", symbol=symbol)
                return None
            
            # Calculate confidence score based on data completeness
            confidence = self._calculate_confidence(
                symbol, current_price, targets, stop_loss
            )
            
            if confidence < self.min_confidence:
                logger.warning(
                    "low_confidence_signal",
                    symbol=symbol,
                    confidence=confidence,
                    min_confidence=self.min_confidence
                )
                return None
            
            # Create signal object
            signal = TradingSignal(
                symbol=symbol,
                current_price=current_price,
                targets=targets,
                stop_loss=stop_loss,
                confidence_score=confidence,
                timestamp=datetime.utcnow()
            )
            
            return signal
            
        except Exception as e:
            logger.error("signal_text_parsing_error", error=str(e))
            return None
    
    def _calculate_confidence(
        self,
        symbol: str,
        current_price: Decimal,
        targets: List[Target],
        stop_loss: Decimal
    ) -> float:
        """
        Calculate confidence score for parsed signal.
        
        Returns:
            Confidence score between 0.0 and 1.0
        """
        score = 0.0
        
        # Symbol found: +0.2
        if symbol:
            score += 0.2
        
        # Current price found: +0.2
        if current_price:
            score += 0.2
        
        # Stop loss found: +0.2
        if stop_loss:
            score += 0.2
        
        # Targets found: +0.1 per target (max 0.4 for 4+ targets)
        score += min(len(targets) * 0.1, 0.4)
        
        # Validate relationships
        if stop_loss and current_price and stop_loss < current_price:
            score += 0.0  # Already validated in model
        
        if targets and current_price:
            if all(t.price > current_price for t in targets):
                score += 0.0  # Already validated in model
        
        return min(score, 1.0)
