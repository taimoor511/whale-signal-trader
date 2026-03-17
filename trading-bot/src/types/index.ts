/**
 * Type definitions for trading bot
 */

export interface Target {
  number: number;
  price: string;
  percentage: string | null;
  hit: boolean;
  hit_at: string | null;
}

export interface TradingSignal {
  signal_id: string;
  timestamp: string;
  symbol: string;
  current_price: string;
  targets: Target[];
  stop_loss: string;
  confidence_score: number;
  screenshot_path?: string;
  raw_text?: string;
  processed: boolean;
  processed_at?: string;
  error_message?: string;
}

export interface Trade {
  id?: number;
  signal_id: string;
  symbol: string;
  side: 'buy' | 'sell';
  entry_price: string;
  quantity: string;
  stop_loss: string;
  targets: Target[];
  current_target: number;
  status: 'open' | 'closed' | 'cancelled' | 'failed';
  pnl?: string;
  pnl_percentage?: string;
  paper_trading: boolean;
  exchange_order_id?: string;
  error_message?: string;
  opened_at: string;
  closed_at?: string;
}

export interface Position {
  symbol: string;
  side: 'long' | 'short';
  size: string;
  entry_price: string;
  current_price: string;
  unrealized_pnl: string;
  stop_loss: string;
  targets: Target[];
  current_target: number;
}

export interface ExchangeConfig {
  name: string;
  apiKey: string;
  secret: string;
  sandbox?: boolean;
  options?: Record<string, any>;
}

export interface TradingConfig {
  paperTrading: boolean;
  maxPositionSize: number;
  riskPercentage: number;
  stopLossMultiplier: number;
  enableShortSelling: boolean;
}

export interface Balance {
  free: number;
  used: number;
  total: number;
}

export interface OrderResult {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: string;
  price: number;
  amount: number;
  filled: number;
  remaining: number;
  status: string;
  timestamp: number;
}
