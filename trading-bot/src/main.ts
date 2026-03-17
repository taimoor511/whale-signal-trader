/**
 * Main entry point for trading bot
 */
import { createLogger } from './utils/logger';
import { config } from './utils/config';
import { DatabaseService } from './services/database';
import { ExchangeService } from './services/exchange';
import { TelegramService } from './services/telegram';
import { RedisService } from './services/redis';
import { TradingService } from './services/trader';

const logger = createLogger('main');

class TradingBot {
  private db: DatabaseService;
  private exchange: ExchangeService;
  private telegram: TelegramService;
  private redis: RedisService;
  private trader: TradingService;
  private running: boolean = false;

  constructor() {
    this.db = new DatabaseService();
    this.exchange = new ExchangeService();
    this.telegram = new TelegramService();
    this.redis = new RedisService();
    this.trader = new TradingService(
      this.db,
      this.exchange,
      this.telegram,
      this.redis
    );
  }

  /**
   * Start the trading bot
   */
  async start(): Promise<void> {
    logger.info('Starting Whale Signal Trading Bot');
    logger.info({
      exchange: config.exchangeName,
      paperTrading: config.paperTrading,
      maxPositionSize: config.maxPositionSize,
      riskPercentage: config.riskPercentage,
    }, 'Bot configuration');

    try {
      // Connect to services
      await this.db.connect();
      await this.redis.connect();

      // Subscribe to new signals
      await this.redis.subscribeToSignals(async (signal) => {
        await this.trader.processSignal(signal);
      });

      // Start monitoring open trades
      this.trader.startMonitoring();

      // Set running status
      this.running = true;
      await this.redis.setStatus('trading:bot:status', 'running');

      logger.info('Trading bot started successfully');

      // Send startup notification
      await this.telegram.sendMessage(
        `🤖 <b>Trading Bot Started</b>\n\n` +
        `Exchange: ${config.exchangeName}\n` +
        `Mode: ${config.paperTrading ? '📝 Paper Trading' : '🔴 Live Trading'}\n` +
        `Max Position: $${config.maxPositionSize}\n` +
        `Risk: ${config.riskPercentage}%\n\n` +
        `⏰ ${new Date().toLocaleString()}`
      );

      // Keep the process running
      await this.keepAlive();
    } catch (error) {
      logger.error({ error }, 'Failed to start trading bot');
      await this.telegram.notifyError('Bot startup failed', { error });
      throw error;
    }
  }

  /**
   * Stop the trading bot gracefully
   */
  async stop(): Promise<void> {
    logger.info('Stopping trading bot');
    this.running = false;

    // Stop monitoring
    this.trader.stopMonitoring();

    // Update status
    await this.redis.setStatus('trading:bot:status', 'stopped');

    // Send stats before shutdown
    const stats = await this.db.getTradingStats();
    if (stats) {
      await this.telegram.sendDailySummary(stats);
    }

    // Disconnect services
    await this.redis.disconnect();
    await this.db.disconnect();

    logger.info('Trading bot stopped');

    await this.telegram.sendMessage(
      `🛑 <b>Trading Bot Stopped</b>\n\n` +
      `⏰ ${new Date().toLocaleString()}`
    );
  }

  /**
   * Keep the process alive
   */
  private async keepAlive(): Promise<void> {
    // Health check interval
    const healthCheckInterval = setInterval(async () => {
      if (this.running) {
        await this.redis.setStatus('trading:bot:heartbeat', Date.now().toString(), 60);
        logger.debug('Heartbeat sent');
      }
    }, 30000); // Every 30 seconds

    // Daily summary (at midnight UTC)
    const dailySummaryInterval = setInterval(async () => {
      const now = new Date();
      if (now.getUTCHours() === 0 && now.getUTCMinutes() === 0) {
        const stats = await this.db.getTradingStats();
        if (stats) {
          await this.telegram.sendDailySummary(stats);
        }
      }
    }, 60000); // Check every minute

    // Wait for shutdown signal
    await new Promise<void>((resolve) => {
      process.on('SIGTERM', () => {
        logger.info('SIGTERM received');
        clearInterval(healthCheckInterval);
        clearInterval(dailySummaryInterval);
        resolve();
      });

      process.on('SIGINT', () => {
        logger.info('SIGINT received');
        clearInterval(healthCheckInterval);
        clearInterval(dailySummaryInterval);
        resolve();
      });
    });

    await this.stop();
  }
}

// Main execution
const bot = new TradingBot();

bot
  .start()
  .catch((error) => {
    logger.fatal({ error }, 'Fatal error');
    process.exit(1);
  });
