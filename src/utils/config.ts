import dotenv from 'dotenv';
import { ServerConfig } from '../types';

dotenv.config();

export const config: ServerConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'fallback-secret-change-in-production',
  hmacSecret: process.env.HMAC_SECRET || 'fallback-hmac-secret-change-in-production',
  tokenExpiry: parseInt(process.env.TOKEN_EXPIRY || '3600', 10),
  maxTokenAgeMinutes: parseInt(process.env.MAX_TOKEN_AGE_MINUTES || '5', 10),
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '60', 10),
  dbPath: process.env.DB_PATH || './data/server.db',
  integrationsPath: process.env.INTEGRATIONS_PATH || './data/integrations.json',
  recordsPath: process.env.RECORDS_PATH || './data/records.json',
  logLevel: process.env.LOG_LEVEL || 'info',
  logFile: process.env.LOG_FILE || './logs/server.log',
  auditLogFile: process.env.AUDIT_LOG_FILE || './logs/audit.log',
};

export function validateConfig(): void {
  const requiredEnvVars = ['JWT_SECRET', 'HMAC_SECRET'];
  
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }

  if (config.nodeEnv === 'production') {
    if (config.jwtSecret.includes('fallback') || config.hmacSecret.includes('fallback')) {
      throw new Error('Fallback secrets detected in production environment');
    }
  }
}