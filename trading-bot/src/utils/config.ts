/**
 * Configuration management
 */
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const ConfigSchema = z.object({
  // Node environment
  nodeEnv: z.enum(['development', 'production', 'test']).default('production'),

  // Database
  postgresHost: z.string().default('postgres'),
  postgresDb: z.string().default('whale_trader'),
  postgresUser: z.string().default('whale_trader'),
  postgresPassword: z.string(),
  postgresPort: z.coerce.number().default(5432),

  // Redis
  redisHost: z.string().default('redis'),
  redisPort: z.coerce.number().default(6379),
  redisDb: z.coerce.number().default(0),

  // Exchange
  exchangeName: z.string().default('binance'),
  exchangeApiKey: z.string().optional(),
  exchangeApiSecret: z.string().optional(),
  exchangeRateLimit: z.coerce.number().default(1200),

  // Trading parameters
  paperTrading: z.coerce.boolean().default(true),
  maxPositionSize: z.coerce.number().default(100),
  riskPercentage: z.coerce.number().default(2),
  stopLossMultiplier: z.coerce.number().default(1.0),
  enableShortSelling: z.coerce.boolean().default(false),

  // Telegram
  telegramBotToken: z.string().optional(),
  telegramChatId: z.string().optional(),

  // Logging
  logLevel: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

type Config = z.infer<typeof ConfigSchema>;

function loadConfig(): Config {
  const rawConfig = {
    nodeEnv: process.env.NODE_ENV,
    postgresHost: process.env.POSTGRES_HOST,
    postgresDb: process.env.POSTGRES_DB,
    postgresUser: process.env.POSTGRES_USER,
    postgresPassword: process.env.POSTGRES_PASSWORD,
    postgresPort: process.env.POSTGRES_PORT,
    redisHost: process.env.REDIS_HOST,
    redisPort: process.env.REDIS_PORT,
    redisDb: process.env.REDIS_DB,
    exchangeName: process.env.EXCHANGE_NAME,
    exchangeApiKey: process.env.EXCHANGE_API_KEY,
    exchangeApiSecret: process.env.EXCHANGE_API_SECRET,
    exchangeRateLimit: process.env.EXCHANGE_RATE_LIMIT,
    paperTrading: process.env.PAPER_TRADING,
    maxPositionSize: process.env.MAX_POSITION_SIZE,
    riskPercentage: process.env.RISK_PERCENTAGE,
    stopLossMultiplier: process.env.STOP_LOSS_MULTIPLIER,
    enableShortSelling: process.env.ENABLE_SHORT_SELLING,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramChatId: process.env.TELEGRAM_CHAT_ID,
    logLevel: process.env.LOG_LEVEL,
  };

  const result = ConfigSchema.safeParse(rawConfig);

  if (!result.success) {
    console.error('Configuration validation failed:', result.error.format());
    throw new Error('Invalid configuration');
  }

  return result.data;
}

export const config = loadConfig();
