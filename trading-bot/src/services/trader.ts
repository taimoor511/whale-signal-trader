/**
 * Core trading logic
 */
import { createLogger } from '../utils/logger';
import { config } from '../utils/config';
import { DatabaseService } from './database';
import { ExchangeService } from './exchange';
import { TelegramService } from './telegram';
import { RedisService } from './redis';
import { TradingSignal, Trade, Target } from '../types';
import {
  calculatePositionSize,
  calculatePnLPercentage,
  hasHitTarget,
  hasHitStopLoss,
  toExchangePrecision,
  sleep,
} from '../utils/helpers';
import Decimal from 'decimal.js';

const logger = createLogger('trader');

export class TradingService {
  private db: DatabaseService;
  private exchange: ExchangeService;
  private telegram: TelegramService;
  private redis: RedisService;
  private monitoringInterval: NodeJS.Timeout | null = null;

  constructor(
    db: DatabaseService,
    exchange: ExchangeService,
    telegram: TelegramService,
    redis: RedisService
  ) {
    this.db = db;
    this.exchange = exchange;
    this.telegram = telegram;
    this.redis = redis;
  }

  /**
   * Process new trading signal
   */
  async processSignal(signal: TradingSignal): Promise<void> {
    logger.info(
      {
        signal_id: signal.signal_id,
        symbol: signal.symbol,
        confidence: signal.confidence_score,
      },
      'Processing signal'
    );

    try {
      // Notify about new signal
      await this.telegram.notifyNewSignal(
        signal.symbol,
        signal.current_price,
        signal.targets
      );

      // Validate signal
      if (!this.validateSignal(signal)) {
        logger.warn({ signal_id: signal.signal_id }, 'Signal validation failed');
        await this.db.markSignalProcessed(signal.signal_id, 'Validation failed');
        return;
      }

      // Execute trade
      const trade = await this.executeTrade(signal);

      if (trade) {
        await this.db.markSignalProcessed(signal.signal_id);
        await this.telegram.notifyTradeOpened(trade);
        await this.redis.publishTradeEvent('trade_opened', trade);
      } else {
        await this.db.markSignalProcessed(
          signal.signal_id,
          'Trade execution failed'
        );
      }
    } catch (error: any) {
      logger.error({ error, signal_id: signal.signal_id }, 'Signal processing error');
      await this.db.markSignalProcessed(signal.signal_id, error.message);
      await this.telegram.notifyError('Signal processing failed', {
        signal_id: signal.signal_id,
        error: error.message,
      });
    }
  }

  /**
   * Validate trading signal
   */
  private validateSignal(signal: TradingSignal): boolean {
    // Check confidence threshold
    if (signal.confidence_score < 0.7) {
      logger.warn(
        { signal_id: signal.signal_id, confidence: signal.confidence_score },
        'Signal confidence too low'
      );
      return false;
    }

    // Validate targets
    if (signal.targets.length === 0) {
      logger.warn({ signal_id: signal.signal_id }, 'No targets in signal');
      return false;
    }

    // Validate stop loss
    const currentPrice = parseFloat(signal.current_price);
    const stopLoss = parseFloat(signal.stop_loss);

    if (stopLoss >= currentPrice) {
      logger.warn({ signal_id: signal.signal_id }, 'Invalid stop loss price');
      return false;
    }

    return true;
  }

  /**
   * Execute trade based on signal
   */
  private async executeTrade(signal: TradingSignal): Promise<Trade | null> {
    try {
      // Get account balance
      const balance = await this.exchange.getBalance('USDT');
      logger.info({ balance: balance.free }, 'Current balance');

      // Get current market price
      const currentPrice = await this.exchange.getCurrentPrice(signal.symbol);
      logger.info({ symbol: signal.symbol, price: currentPrice }, 'Current market price');

      // Calculate position size
      const entryPrice = currentPrice;
      const stopLoss = parseFloat(signal.stop_loss) * config.stopLossMultiplier;

      const quantity = calculatePositionSize(
        balance.free,
        entryPrice,
        stopLoss,
        config.riskPercentage,
        config.maxPositionSize
      );

      const quantityRounded = toExchangePrecision(quantity, 4);

      logger.info(
        {
          symbol: signal.symbol,
          quantity: quantityRounded,
          entryPrice,
          stopLoss,
        },
        'Position calculated'
      );

      // Place market buy order
      const buyOrder = await this.exchange.marketBuy(signal.symbol, quantityRounded);

      if (!buyOrder) {
        logger.error('Failed to place buy order');
        return null;
      }

      // Create trade record
      const trade: Partial<Trade> = {
        signal_id: signal.signal_id,
        symbol: signal.symbol,
        side: 'buy',
        entry_price: buyOrder.price.toString(),
        quantity: quantityRounded.toString(),
        stop_loss: stopLoss.toString(),
        targets: signal.targets,
        current_target: 1,
        status: 'open',
        paper_trading: config.paperTrading,
        exchange_order_id: buyOrder.id,
        opened_at: new Date().toISOString(),
      };

      const tradeId = await this.db.createTrade(trade);

      if (!tradeId) {
        logger.error('Failed to create trade record');
        return null;
      }

      // Place stop-loss order
      await this.exchange.stopLossOrder(
        signal.symbol,
        quantityRounded,
        stopLoss
      );

      logger.info({ tradeId, symbol: signal.symbol }, 'Trade opened successfully');

      return { ...trade, id: tradeId } as Trade;
    } catch (error: any) {
      logger.error({ error, signal_id: signal.signal_id }, 'Trade execution error');
      await this.telegram.notifyError('Trade execution failed', {
        signal_id: signal.signal_id,
        error: error.message,
      });
      return null;
    }
  }

  /**
   * Start monitoring open trades
   */
  startMonitoring(): void {
    logger.info('Starting trade monitoring');

    this.monitoringInterval = setInterval(async () => {
      try {
        await this.monitorTrades();
      } catch (error) {
        logger.error({ error }, 'Trade monitoring error');
      }
    }, 10000); // Check every 10 seconds
  }

  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      logger.info('Trade monitoring stopped');
    }
  }

  /**
   * Monitor all open trades
   */
  private async monitorTrades(): Promise<void> {
    const openTrades = await this.db.getOpenTrades();

    for (const trade of openTrades) {
      try {
        await this.monitorTrade(trade);
        await sleep(500); // Rate limiting
      } catch (error) {
        logger.error({ error, tradeId: trade.id }, 'Error monitoring trade');
      }
    }
  }

  /**
   * Monitor individual trade
   */
  private async monitorTrade(trade: Trade): Promise<void> {
    const currentPrice = await this.exchange.getCurrentPrice(trade.symbol);

    logger.debug(
      {
        tradeId: trade.id,
        symbol: trade.symbol,
        currentPrice,
        entryPrice: trade.entry_price,
      },
      'Monitoring trade'
    );

    // Check stop loss
    if (hasHitStopLoss(currentPrice, parseFloat(trade.stop_loss))) {
      logger.warn({ tradeId: trade.id }, 'Stop loss hit');
      await this.closeTrade(trade, currentPrice, 'stop_loss');
      return;
    }

    // Check targets
    const currentTarget = trade.targets[trade.current_target - 1];

    if (currentTarget && hasHitTarget(currentPrice, parseFloat(currentTarget.price))) {
      logger.info(
        {
          tradeId: trade.id,
          target: trade.current_target,
          price: currentTarget.price,
        },
        'Target hit'
      );

      // Mark target as hit
      trade.targets[trade.current_target - 1].hit = true;
      trade.targets[trade.current_target - 1].hit_at = new Date().toISOString();

      await this.telegram.notifyTargetHit(
        trade,
        trade.current_target,
        currentTarget.price,
        currentPrice.toString()
      );

      // Move to next target or close trade
      if (trade.current_target >= trade.targets.length) {
        logger.info({ tradeId: trade.id }, 'All targets hit, closing trade');
        await this.closeTrade(trade, currentPrice, 'targets_complete');
      } else {
        trade.current_target += 1;
        await this.db.updateTrade(trade.id!, {
          current_target: trade.current_target,
          targets: trade.targets,
        });

        await this.redis.publishTradeEvent('target_hit', {
          tradeId: trade.id,
          target: trade.current_target - 1,
        });
      }
    }
  }

  /**
   * Close trade
   */
  private async closeTrade(
    trade: Trade,
    exitPrice: number,
    reason: 'targets_complete' | 'stop_loss' | 'manual'
  ): Promise<void> {
    logger.info({ tradeId: trade.id, reason }, 'Closing trade');

    try {
      // Calculate PnL
      const entryPrice = parseFloat(trade.entry_price);
      const quantity = parseFloat(trade.quantity);
      const pnl = (exitPrice - entryPrice) * quantity;
      const pnlPercentage = calculatePnLPercentage(entryPrice, exitPrice, 'buy');

      // Update database
      await this.db.closeTrade(
        trade.id!,
        exitPrice.toString(),
        pnl.toString(),
        pnlPercentage.toString()
      );

      // Update paper trading balance
      if (config.paperTrading) {
        this.exchange.updatePaperBalance(trade.symbol, pnl);
      }

      // Notify
      await this.telegram.notifyTradeClosed(
        { ...trade, pnl: pnl.toString(), pnl_percentage: pnlPercentage.toString() },
        reason
      );

      await this.redis.publishTradeEvent('trade_closed', {
        tradeId: trade.id,
        pnl,
        pnlPercentage,
        reason,
      });

      logger.info(
        { tradeId: trade.id, pnl, pnlPercentage },
        'Trade closed successfully'
      );
    } catch (error) {
      logger.error({ error, tradeId: trade.id }, 'Error closing trade');
    }
  }
}
