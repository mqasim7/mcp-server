import winston from 'winston';
import { config } from './config';
import { AuditLogEntry } from '../types';

// Main application logger
export const logger = winston.createLogger({
  level: config.logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'mcp-server' },
  transports: [
    new winston.transports.File({ filename: config.logFile }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
});

// Separate audit logger for security events
export const auditLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: 'mcp-audit' },
  transports: [
    new winston.transports.File({ filename: config.auditLogFile })
  ],
});

export function logAuditEvent(entry: AuditLogEntry): void {
  auditLogger.info('audit_event', entry);
}

export function createAuditEntry(
  userId: string,
  tool: string,
  method: string,
  status: 'success' | 'error' | 'denied',
  latency: number,
  error?: string,
  ip?: string
): AuditLogEntry {
  return {
    timestamp: new Date().toISOString(),
    userId,
    tool,
    method,
    status,
    latency,
    error,
    ip,
  };
}