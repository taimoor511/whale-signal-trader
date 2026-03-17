/**
 * Database service for PostgreSQL operations
 */
import { Pool, PoolClient } from 'pg';
import { config } from '../utils/config';
import { createLogger } from '../utils/logger';
import { Trade, TradingSignal } from '../types';

const logger = createLogger('database');

export class DatabaseService {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: config.postgresHost,
      port: config.postgresPort,
      database: config.postgresDb,
      user: config.postgresUser,
      password: config.postgresPassword,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    this.pool.on('error', (err) => {
      logger.error({ err }, 'Unexpected database pool error');
    });
  }

  async connect(): Promise<void> {
    try {
      const client = await this.pool.connect();
      await client.query('SELECT NOW()');
      client.release();
      logger.info({ host: config.postgresHost }, 'Database connected');
    } catch (error) {
      logger.error({ error }, 'Database connection failed');
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
    logger.info('Database disconnected');
  }

  /**
   * Get unprocessed signals
   */
  async getUnprocessedSignals(limit: number = 10): Promise<TradingSignal[]> {
    const query = `
      SELECT * FROM signals
      WHERE processed = FALSE
      ORDER BY created_at ASC
      LIMIT $1
    `;

    try {
      const result = await this.pool.query(query, [limit]);
      return result.rows;
    } catch (error) {
      logger.error({ error }, 'Failed to get unprocessed signals');
      return [];
    }
  }

  /**
   * Mark signal as processed
   */
  async markSignalProcessed(
    signalId: string,
    error?: string
  ): Promise<void> {
    const query = `
      UPDATE signals
      SET processed = TRUE,
          processed_at = NOW(),
          error_message = $2,
          updated_at = NOW()
      WHERE signal_id = $1
    `;

    try {
      await this.pool.query(query, [signalId, error || null]);
      logger.debug({ signalId }, 'Signal marked as processed');
    } catch (err) {
      logger.error({ err, signalId }, 'Failed to mark signal as processed');
    }
  }

  /**
   * Create new trade record
   */
  async createTrade(trade: Partial<Trade>): Promise<number | null> {
    const query = `
      INSERT INTO trades (
        signal_id, symbol, side, entry_price, quantity,
        stop_loss, targets, current_target, status,
        paper_trading, exchange_order_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `;

    const values = [
      trade.signal_id,
      trade.symbol,
      trade.side,
      trade.entry_price,
      trade.quantity,
      trade.stop_loss,
      JSON.stringify(trade.targets),
      trade.current_target || 1,
      trade.status || 'open',
      trade.paper_trading ?? true,
      trade.exchange_order_id || null,
    ];

    try {
      const result = await this.pool.query(query, values);
      const tradeId = result.rows[0].id;
      logger.info({ tradeId, symbol: trade.symbol }, 'Trade created');
      return tradeId;
    } catch (error) {
      logger.error({ error, trade }, 'Failed to create trade');
      return null;
    }
  }

  /**
   * Update trade
   */
  async updateTrade(
    tradeId: number,
    updates: Partial<Trade>
  ): Promise<boolean> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, value]) => {
      if (value !== undefined) {
        fields.push(`${key} = $${paramCount}`);
        values.push(key === 'targets' ? JSON.stringify(value) : value);
        paramCount++;
      }
    });

    if (fields.length === 0) return false;

    fields.push(`updated_at = NOW()`);
    values.push(tradeId);

    const query = `
      UPDATE trades
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
    `;

    try {
      await this.pool.query(query, values);
      logger.debug({ tradeId, updates }, 'Trade updated');
      return true;
    } catch (error) {
      logger.error({ error, tradeId }, 'Failed to update trade');
      return false;
    }
  }

  /**
   * Get open trades
   */
  async getOpenTrades(): Promise<Trade[]> {
    const query = `
      SELECT * FROM trades
      WHERE status = 'open'
      ORDER BY opened_at ASC
    `;

    try {
      const result = await this.pool.query(query);
      return result.rows;
    } catch (error) {
      logger.error({ error }, 'Failed to get open trades');
      return [];
    }
  }

  /**
   * Get trade by ID
   */
  async getTradeById(tradeId: number): Promise<Trade | null> {
    const query = 'SELECT * FROM trades WHERE id = $1';

    try {
      const result = await this.pool.query(query, [tradeId]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error({ error, tradeId }, 'Failed to get trade');
      return null;
    }
  }

  /**
   * Close trade
   */
  async closeTrade(
    tradeId: number,
    exitPrice: string,
    pnl: string,
    pnlPercentage: string
  ): Promise<boolean> {
    const query = `
      UPDATE trades
      SET status = 'closed',
          closed_at = NOW(),
          pnl = $2,
          pnl_percentage = $3,
          updated_at = NOW()
      WHERE id = $1
    `;

    try {
      await this.pool.query(query, [tradeId, pnl, pnlPercentage]);
      logger.info({ tradeId, pnl, pnlPercentage }, 'Trade closed');
      return true;
    } catch (error) {
      logger.error({ error, tradeId }, 'Failed to close trade');
      return false;
    }
  }

  /**
   * Get trading statistics
   */
  async getTradingStats(): Promise<any> {
    const query = `
      SELECT
        COUNT(*) as total_trades,
        COUNT(*) FILTER (WHERE status = 'open') as open_trades,
        COUNT(*) FILTER (WHERE status = 'closed' AND pnl > 0) as winning_trades,
        COUNT(*) FILTER (WHERE status = 'closed' AND pnl < 0) as losing_trades,
        COALESCE(SUM(pnl) FILTER (WHERE status = 'closed'), 0) as total_pnl,
        COALESCE(AVG(pnl_percentage) FILTER (WHERE status = 'closed'), 0) as avg_pnl_percentage
      FROM trades
    `;

    try {
      const result = await this.pool.query(query);
      return result.rows[0];
    } catch (error) {
      logger.error({ error }, 'Failed to get trading stats');
      return null;
    }
  }
}
