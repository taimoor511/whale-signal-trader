/**
 * Telegram notification service
 */
import { Telegraf } from 'telegraf';
import { config } from '../utils/config';
import { createLogger } from '../utils/logger';
import { Trade } from '../types';
import { formatCurrency } from '../utils/helpers';

const logger = createLogger('telegram');

export class TelegramService {
  private bot: Telegraf | null = null;
  private chatId: string | null = null;
  private enabled: boolean = false;

  constructor() {
    if (config.telegramBotToken && config.telegramChatId) {
      this.bot = new Telegraf(config.telegramBotToken);
      this.chatId = config.telegramChatId;
      this.enabled = true;
      logger.info('Telegram notifications enabled');
    } else {
      logger.warn('Telegram not configured, notifications disabled');
    }
  }

  /**
   * Send notification message
   */
  async sendMessage(message: string): Promise<void> {
    if (!this.enabled || !this.bot || !this.chatId) {
      logger.debug({ message }, 'Telegram notification skipped (not configured)');
      return;
    }

    try {
      await this.bot.telegram.sendMessage(this.chatId, message, {
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });
      logger.debug('Telegram message sent');
    } catch (error) {
      logger.error({ error, message }, 'Failed to send Telegram message');
    }
  }

  /**
   * Notify new signal received
   */
  async notifyNewSignal(symbol: string, currentPrice: string, targets: any[]): Promise<void> {
    const message = `
🐋 <b>New Whale Signal</b>

💰 <b>Symbol:</b> ${symbol}
📊 <b>Current Price:</b> $${currentPrice}
🎯 <b>Targets:</b> ${targets.length}

${targets.map(t => `   T${t.number}: $${t.price}`).join('\n')}

⏰ ${new Date().toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }

  /**
   * Notify trade opened
   */
  async notifyTradeOpened(trade: Trade): Promise<void> {
    const mode = trade.paper_trading ? '📝 PAPER' : '🔴 LIVE';
    const message = `
${mode} <b>Trade Opened</b>

💹 <b>${trade.symbol}</b>
📈 Entry: $${formatCurrency(parseFloat(trade.entry_price), 6)}
📊 Quantity: ${formatCurrency(parseFloat(trade.quantity), 4)}
🛑 Stop Loss: $${formatCurrency(parseFloat(trade.stop_loss), 6)}

🎯 Targets: ${trade.targets.length}
${trade.targets.map(t => `   T${t.number}: $${t.price}`).join('\n')}

🆔 Trade ID: ${trade.id}
⏰ ${new Date(trade.opened_at).toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }

  /**
   * Notify target hit
   */
  async notifyTargetHit(
    trade: Trade,
    targetNumber: number,
    targetPrice: string,
    currentPrice: string
  ): Promise<void> {
    const mode = trade.paper_trading ? '📝' : '🔴';
    const message = `
${mode} <b>🎯 Target ${targetNumber} Hit!</b>

💹 <b>${trade.symbol}</b>
🎯 Target Price: $${formatCurrency(parseFloat(targetPrice), 6)}
📊 Current Price: $${formatCurrency(parseFloat(currentPrice), 6)}

Entry: $${formatCurrency(parseFloat(trade.entry_price), 6)}
Profit: ${((parseFloat(currentPrice) - parseFloat(trade.entry_price)) / parseFloat(trade.entry_price) * 100).toFixed(2)}%

🆔 Trade ID: ${trade.id}
⏰ ${new Date().toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }

  /**
   * Notify trade closed
   */
  async notifyTradeClosed(
    trade: Trade,
    reason: 'targets_complete' | 'stop_loss' | 'manual'
  ): Promise<void> {
    const mode = trade.paper_trading ? '📝 PAPER' : '🔴 LIVE';
    const pnl = parseFloat(trade.pnl || '0');
    const pnlEmoji = pnl > 0 ? '✅' : '❌';
    const reasonText = {
      targets_complete: '🎯 All Targets Hit',
      stop_loss: '🛑 Stop Loss Hit',
      manual: '👤 Manual Close',
    }[reason];

    const message = `
${mode} <b>${pnlEmoji} Trade Closed</b>

💹 <b>${trade.symbol}</b>
${reasonText}

📊 Entry: $${formatCurrency(parseFloat(trade.entry_price), 6)}
💰 PnL: ${pnl > 0 ? '+' : ''}$${formatCurrency(pnl, 2)} (${trade.pnl_percentage}%)

🎯 Targets Hit: ${trade.targets.filter(t => t.hit).length}/${trade.targets.length}

🆔 Trade ID: ${trade.id}
⏰ ${new Date().toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }

  /**
   * Notify error
   */
  async notifyError(error: string, context?: any): Promise<void> {
    const message = `
⚠️ <b>Trading Bot Error</b>

${error}

${context ? `Context: ${JSON.stringify(context, null, 2)}` : ''}

⏰ ${new Date().toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }

  /**
   * Send daily summary
   */
  async sendDailySummary(stats: any): Promise<void> {
    const winRate = stats.total_trades > 0
      ? ((stats.winning_trades / stats.total_trades) * 100).toFixed(2)
      : '0.00';

    const message = `
📊 <b>Daily Trading Summary</b>

📈 Total Trades: ${stats.total_trades}
✅ Winning: ${stats.winning_trades}
❌ Losing: ${stats.losing_trades}
📊 Win Rate: ${winRate}%

💰 Total PnL: ${stats.total_pnl > 0 ? '+' : ''}$${formatCurrency(stats.total_pnl, 2)}
📊 Avg PnL%: ${stats.avg_pnl_percentage > 0 ? '+' : ''}${formatCurrency(stats.avg_pnl_percentage, 2)}%

🔄 Open Trades: ${stats.open_trades}

⏰ ${new Date().toLocaleString()}
    `.trim();

    await this.sendMessage(message);
  }
}
