/**
 * Redis service for pub/sub messaging
 */
import { createClient, RedisClientType } from 'redis';
import { config } from '../utils/config';
import { createLogger } from '../utils/logger';
import { TradingSignal } from '../types';

const logger = createLogger('redis');

export class RedisService {
  private client: RedisClientType;
  private subscriber: RedisClientType;
  public static readonly SIGNAL_CHANNEL = 'whale:signals:new';

  constructor() {
    const redisUrl = `redis://${config.redisHost}:${config.redisPort}/${config.redisDb}`;

    this.client = createClient({ url: redisUrl });
    this.subscriber = createClient({ url: redisUrl });

    this.client.on('error', (err) => {
      logger.error({ err }, 'Redis client error');
    });

    this.subscriber.on('error', (err) => {
      logger.error({ err }, 'Redis subscriber error');
    });
  }

  async connect(): Promise<void> {
    try {
      await this.client.connect();
      await this.subscriber.connect();
      logger.info({ host: config.redisHost }, 'Redis connected');
    } catch (error) {
      logger.error({ error }, 'Redis connection failed');
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
    await this.subscriber.quit();
    logger.info('Redis disconnected');
  }

  /**
   * Subscribe to new signals
   */
  async subscribeToSignals(
    callback: (signal: TradingSignal) => Promise<void>
  ): Promise<void> {
    try {
      await this.subscriber.subscribe(
        RedisService.SIGNAL_CHANNEL,
        async (message) => {
          try {
            const signal: TradingSignal = JSON.parse(message);
            logger.debug(
              { signal_id: signal.signal_id, symbol: signal.symbol },
              'New signal received'
            );
            await callback(signal);
          } catch (error) {
            logger.error({ error, message }, 'Failed to parse signal message');
          }
        }
      );

      logger.info('Subscribed to signal channel');
    } catch (error) {
      logger.error({ error }, 'Failed to subscribe to signals');
      throw error;
    }
  }

  /**
   * Set service status
   */
  async setStatus(key: string, value: string, ttl: number = 300): Promise<void> {
    try {
      await this.client.setEx(key, ttl, value);
    } catch (error) {
      logger.error({ error, key }, 'Failed to set status');
    }
  }

  /**
   * Get service status
   */
  async getStatus(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error({ error, key }, 'Failed to get status');
      return null;
    }
  }

  /**
   * Publish trade event
   */
  async publishTradeEvent(event: string, data: any): Promise<void> {
    try {
      await this.client.publish(
        'whale:trades:events',
        JSON.stringify({ event, data, timestamp: new Date().toISOString() })
      );
    } catch (error) {
      logger.error({ error, event }, 'Failed to publish trade event');
    }
  }
}
