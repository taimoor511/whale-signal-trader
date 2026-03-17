/**
 * Exchange service using CCXT
 */
import ccxt from 'ccxt';
import { config } from '../utils/config';
import { createLogger } from '../utils/logger';
import { Balance, OrderResult } from '../types';
import { retry, sleep } from '../utils/helpers';

const logger = createLogger('exchange');

export class ExchangeService {
  private exchange: ccxt.Exchange | null = null;
  private paperTrading: boolean;
  private mockMode: boolean = false;
  private paperBalance: Map<string, Balance>;
  private mockPrices: Map<string, number> = new Map();

  constructor() {
    this.paperTrading = config.paperTrading;
    this.paperBalance = new Map();

    // Check if API keys are provided
    const hasApiKeys = config.exchangeApiKey && config.exchangeApiSecret;

    if (!hasApiKeys) {
      this.mockMode = true;
      logger.warn('⚠️  No exchange API keys found - running in MOCK mode');
      logger.warn('   Signal parsing will work, but prices are simulated');
      logger.warn('   Add EXCHANGE_API_KEY and EXCHANGE_API_SECRET to .env for real prices');
      this.initPaperBalance();
      return;
    }

    // Initialize exchange
    const ExchangeClass = ccxt[config.exchangeName as keyof typeof ccxt] as any;

    if (!ExchangeClass) {
      throw new Error(`Exchange ${config.exchangeName} not supported`);
    }

    try {
      this.exchange = new ExchangeClass({
        apiKey: config.exchangeApiKey,
        secret: config.exchangeApiSecret,
        enableRateLimit: true,
        rateLimit: config.exchangeRateLimit,
        options: {
          defaultType: 'spot',
        },
      });

      if (this.paperTrading) {
        logger.info('📝 Paper trading mode enabled (real exchange prices)');
        this.initPaperBalance();
      } else {
        logger.warn('🔴 LIVE TRADING MODE ENABLED - REAL MONEY AT RISK!');
      }
    } catch (error) {
      logger.error({ error }, 'Failed to initialize exchange, falling back to MOCK mode');
      this.mockMode = true;
      this.exchange = null;
      this.initPaperBalance();
    }
  }

  /**
   * Initialize paper trading balance
   */
  private initPaperBalance(): void {
    const startingBalance = 10000; // $10,000 paper money
    this.paperBalance.set('USDT', {
      free: startingBalance,
      used: 0,
      total: startingBalance,
    });
    logger.info({ balance: startingBalance }, '💰 Paper trading balance initialized');
  }

  /**
   * Get account balance
   */
  async getBalance(currency: string = 'USDT'): Promise<Balance> {
    if (this.paperTrading) {
      const balance = this.paperBalance.get(currency);
      if (balance) {
        return balance;
      }
      return { free: 0, used: 0, total: 0 };
    }

    try {
      const balance = await retry(() => this.exchange.fetchBalance());
      const currencyBalance = balance[currency] || { free: 0, used: 0, total: 0 };

      return {
        free: currencyBalance.free || 0,
        used: currencyBalance.used || 0,
        total: currencyBalance.total || 0,
      };
    } catch (error) {
      logger.error({ error, currency }, 'Failed to fetch balance');
      throw error;
    }
  }

  /**
   * Get current market price
   */
  async getCurrentPrice(symbol: string): Promise<number> {
    // Mock mode: return simulated price based on symbol
    if (this.mockMode || !this.exchange) {
      return this.getMockPrice(symbol);
    }

    try {
      const ticker = await retry(() => this.exchange!.fetchTicker(symbol));
      return ticker.last || ticker.close || 0;
    } catch (error) {
      logger.error({ error, symbol }, 'Failed to fetch price, using mock');
      return this.getMockPrice(symbol);
    }
  }

  /**
   * Get mock price for testing without exchange connection
   */
  private getMockPrice(symbol: string): number {
    // Use cached mock price if available
    if (this.mockPrices.has(symbol)) {
      // Add slight random variation (+/- 0.5%)
      const basePrice = this.mockPrices.get(symbol)!;
      const variation = basePrice * (Math.random() * 0.01 - 0.005);
      return basePrice + variation;
    }

    // Generate realistic mock prices for common pairs
    const mockPriceMap: Record<string, number> = {
      'BTC/USDT': 67000,
      'BTCUSDT': 67000,
      'ETH/USDT': 3500,
      'ETHUSDT': 3500,
      'BNB/USDT': 520,
      'BNBUSDT': 520,
      'SOL/USDT': 140,
      'SOLUSDT': 140,
      'XRP/USDT': 0.58,
      'XRPUSDT': 0.58,
      'ADA/USDT': 0.65,
      'ADAUSDT': 0.65,
      'DOGE/USDT': 0.15,
      'DOGEUSDT': 0.15,
      'DOT/USDT': 8.5,
      'DOTUSDT': 8.5,
      'MATIC/USDT': 1.1,
      'MATICUSDT': 1.1,
      'HBAR/USDT': 0.098,
      'HBARUSDT': 0.098,
    };

    // Find price (handle both formats: BTC/USDT and BTCUSDT)
    const normalizedSymbol = symbol.replace('/', '');
    const price = mockPriceMap[symbol] || mockPriceMap[normalizedSymbol] || 1.0;
    
    this.mockPrices.set(symbol, price);
    logger.debug({ symbol, price }, 'Using mock price');
    return price;
  }

  /**
   * Place market buy order
   */
  async marketBuy(
    symbol: string,
    amount: number
  ): Promise<OrderResult | null> {
    if (this.paperTrading) {
      return this.simulateMarketOrder(symbol, 'buy', amount);
    }

    try {
      const order = await retry(() =>
        this.exchange.createMarketBuyOrder(symbol, amount)
      );

      logger.info({ symbol, amount, orderId: order.id }, 'Market buy executed');

      return this.formatOrder(order);
    } catch (error) {
      logger.error({ error, symbol, amount }, 'Market buy failed');
      return null;
    }
  }

  /**
   * Place limit sell order
   */
  async limitSell(
    symbol: string,
    amount: number,
    price: number
  ): Promise<OrderResult | null> {
    if (this.paperTrading) {
      return this.simulateLimitOrder(symbol, 'sell', amount, price);
    }

    try {
      const order = await retry(() =>
        this.exchange.createLimitSellOrder(symbol, amount, price)
      );

      logger.info(
        { symbol, amount, price, orderId: order.id },
        'Limit sell placed'
      );

      return this.formatOrder(order);
    } catch (error) {
      logger.error({ error, symbol, amount, price }, 'Limit sell failed');
      return null;
    }
  }

  /**
   * Place stop-loss order
   */
  async stopLossOrder(
    symbol: string,
    amount: number,
    stopPrice: number
  ): Promise<OrderResult | null> {
    if (this.paperTrading) {
      // Paper trading: store stop loss for monitoring
      logger.info(
        { symbol, amount, stopPrice },
        'Paper stop-loss order placed'
      );
      return {
        id: `paper_sl_${Date.now()}`,
        symbol,
        side: 'sell',
        type: 'stop_loss',
        price: stopPrice,
        amount,
        filled: 0,
        remaining: amount,
        status: 'open',
        timestamp: Date.now(),
      };
    }

    try {
      // Different exchanges have different stop-loss implementations
      const order = await retry(() =>
        this.exchange.createOrder(symbol, 'stop_loss', 'sell', amount, stopPrice)
      );

      logger.info(
        { symbol, amount, stopPrice, orderId: order.id },
        'Stop-loss order placed'
      );

      return this.formatOrder(order);
    } catch (error) {
      logger.error({ error, symbol, amount, stopPrice }, 'Stop-loss order failed');
      // Fallback to limit order if stop-loss not supported
      logger.warn('Falling back to limit sell for stop-loss');
      return this.limitSell(symbol, amount, stopPrice);
    }
  }

  /**
   * Cancel order
   */
  async cancelOrder(orderId: string, symbol: string): Promise<boolean> {
    if (this.paperTrading) {
      logger.info({ orderId, symbol }, 'Paper order cancelled');
      return true;
    }

    try {
      await retry(() => this.exchange.cancelOrder(orderId, symbol));
      logger.info({ orderId, symbol }, 'Order cancelled');
      return true;
    } catch (error) {
      logger.error({ error, orderId, symbol }, 'Failed to cancel order');
      return false;
    }
  }

  /**
   * Get order status
   */
  async getOrderStatus(orderId: string, symbol: string): Promise<OrderResult | null> {
    if (this.paperTrading) {
      // Return simulated filled status
      return {
        id: orderId,
        symbol,
        side: 'buy',
        type: 'market',
        price: 0,
        amount: 0,
        filled: 0,
        remaining: 0,
        status: 'closed',
        timestamp: Date.now(),
      };
    }

    try {
      const order = await retry(() => this.exchange.fetchOrder(orderId, symbol));
      return this.formatOrder(order);
    } catch (error) {
      logger.error({ error, orderId, symbol }, 'Failed to fetch order');
      return null;
    }
  }

  /**
   * Simulate market order (paper trading)
   */
  private async simulateMarketOrder(
    symbol: string,
    side: 'buy' | 'sell',
    amount: number
  ): Promise<OrderResult> {
    const price = await this.getCurrentPrice(symbol);
    const cost = amount * price;

    if (side === 'buy') {
      const usdtBalance = this.paperBalance.get('USDT')!;
      if (usdtBalance.free < cost) {
        throw new Error('Insufficient paper trading balance');
      }

      usdtBalance.free -= cost;
      usdtBalance.used += cost;

      logger.info(
        { symbol, amount, price, cost },
        'Paper market buy executed'
      );
    }

    return {
      id: `paper_${Date.now()}`,
      symbol,
      side,
      type: 'market',
      price,
      amount,
      filled: amount,
      remaining: 0,
      status: 'closed',
      timestamp: Date.now(),
    };
  }

  /**
   * Simulate limit order (paper trading)
   */
  private simulateLimitOrder(
    symbol: string,
    side: 'buy' | 'sell',
    amount: number,
    price: number
  ): OrderResult {
    logger.info({ symbol, amount, price, side }, 'Paper limit order placed');

    return {
      id: `paper_${Date.now()}`,
      symbol,
      side,
      type: 'limit',
      price,
      amount,
      filled: 0,
      remaining: amount,
      status: 'open',
      timestamp: Date.now(),
    };
  }

  /**
   * Format CCXT order to OrderResult
   */
  private formatOrder(order: ccxt.Order): OrderResult {
    return {
      id: order.id,
      symbol: order.symbol,
      side: order.side as 'buy' | 'sell',
      type: order.type,
      price: order.price || 0,
      amount: order.amount || 0,
      filled: order.filled || 0,
      remaining: order.remaining || 0,
      status: order.status || 'open',
      timestamp: order.timestamp || Date.now(),
    };
  }

  /**
   * Update paper trading balance after trade
   */
  updatePaperBalance(symbol: string, pnl: number): void {
    if (!this.paperTrading) return;

    const usdtBalance = this.paperBalance.get('USDT')!;
    usdtBalance.free += pnl;
    usdtBalance.total += pnl;

    logger.info({ pnl, newBalance: usdtBalance.free }, 'Paper balance updated');
  }
}
