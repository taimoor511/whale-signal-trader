/**
 * Utility helper functions
 */
import Decimal from 'decimal.js';

/**
 * Calculate position size based on account balance and risk percentage
 */
export function calculatePositionSize(
  balance: number,
  entryPrice: number,
  stopLoss: number,
  riskPercentage: number,
  maxPositionSize: number
): number {
  // Calculate risk per unit
  const riskPerUnit = Math.abs(entryPrice - stopLoss);

  // Calculate total risk amount
  const totalRiskAmount = (balance * riskPercentage) / 100;

  // Calculate position size
  const calculatedSize = totalRiskAmount / riskPerUnit;

  // Apply maximum position size limit
  const maxSize = maxPositionSize / entryPrice;
  const positionSize = Math.min(calculatedSize, maxSize);

  return positionSize;
}

/**
 * Calculate take profit levels based on targets
 */
export function calculateTakeProfitLevels(
  entryPrice: number,
  targets: Array<{ price: string; percentage?: string }>
): Array<{ price: number; quantity: number }> {
  const levels: Array<{ price: number; quantity: number }> = [];
  const totalTargets = targets.length;

  targets.forEach((target, index) => {
    const price = parseFloat(target.price);
    // Distribute position evenly across targets
    // Sell more at later targets (weighted distribution)
    const weight = (index + 1) / ((totalTargets * (totalTargets + 1)) / 2);
    levels.push({
      price,
      quantity: weight,
    });
  });

  return levels;
}

/**
 * Format number to exchange precision
 */
export function toExchangePrecision(
  value: number,
  precision: number = 8
): number {
  return parseFloat(new Decimal(value).toFixed(precision));
}

/**
 * Calculate PnL percentage
 */
export function calculatePnLPercentage(
  entryPrice: number,
  exitPrice: number,
  side: 'buy' | 'sell'
): number {
  if (side === 'buy') {
    return ((exitPrice - entryPrice) / entryPrice) * 100;
  } else {
    return ((entryPrice - exitPrice) / entryPrice) * 100;
  }
}

/**
 * Validate trading symbol format
 */
export function validateSymbol(symbol: string): boolean {
  // Should be in format like BTCUSDT, ETHUSDT, etc.
  const regex = /^[A-Z]{2,10}(USDT|BUSD)$/;
  return regex.test(symbol);
}

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry async function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error;

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      if (i < maxRetries - 1) {
        const delay = baseDelay * Math.pow(2, i);
        await sleep(delay);
      }
    }
  }

  throw lastError!;
}

/**
 * Format currency for display
 */
export function formatCurrency(amount: number, decimals: number = 2): string {
  return new Decimal(amount).toFixed(decimals);
}

/**
 * Check if price has hit target with tolerance
 */
export function hasHitTarget(
  currentPrice: number,
  targetPrice: number,
  tolerance: number = 0.001
): boolean {
  const diff = Math.abs(currentPrice - targetPrice) / targetPrice;
  return currentPrice >= targetPrice || diff <= tolerance;
}

/**
 * Check if stop loss is hit
 */
export function hasHitStopLoss(
  currentPrice: number,
  stopLoss: number,
  tolerance: number = 0.001
): boolean {
  const diff = Math.abs(currentPrice - stopLoss) / stopLoss;
  return currentPrice <= stopLoss || diff <= tolerance;
}
