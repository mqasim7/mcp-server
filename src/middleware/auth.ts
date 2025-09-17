import { Request, Response, NextFunction } from 'express';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { TokenAuthenticator } from '../auth/tokenAuth';
import { config } from '../utils/config';
import { logger, logAuditEvent, createAuditEntry } from '../utils/logger';
import { AuthenticatedRequest } from '../types';

// Extend Express Request to include auth info
declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedRequest;
    }
  }
}

const tokenAuth = new TokenAuthenticator();

// Rate limiter per token
const rateLimiter = new RateLimiterMemory({
  points: config.rateLimitMaxRequests,
  duration: Math.floor(config.rateLimitWindowMs / 1000),
});

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return null;
}

/**
 * Middleware to authenticate requests using HMAC-signed tokens
 */
export function authenticateToken(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const token = extractToken(req);
  
  if (!token) {
    const latency = Date.now() - startTime;
    logAuditEvent(createAuditEntry(
      'anonymous', 
      'auth', 
      'authenticate', 
      'denied', 
      latency,
      'Missing authorization token',
      req.ip
    ));
    
    res.status(401).json({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32001,
        message: 'Authorization required',
        data: { hint: 'Include Bearer token in Authorization header' }
      }
    });
    return;
  }

  const authRequest = tokenAuth.validateToken(token);
  
  if (!authRequest) {
    const latency = Date.now() - startTime;
    logAuditEvent(createAuditEntry(
      'unknown', 
      'auth', 
      'authenticate', 
      'denied', 
      latency,
      'Invalid or expired token',
      req.ip
    ));
    
    res.status(401).json({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32002,
        message: 'Invalid or expired token'
      }
    });
    return;
  }

  req.auth = authRequest;
  next();
}

/**
 * Middleware to enforce rate limiting per token
 */
export async function enforceRateLimit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // Use token-based key for rate limiting, fallback to IP
    const token = extractToken(req);
    const rateLimitKey = token ? tokenAuth.getTokenId(token) : req.ip || 'anonymous';
    
    const rateLimitResult = await rateLimiter.consume(rateLimitKey);
    
    // Add rate limit headers
    res.set({
      'X-RateLimit-Limit': config.rateLimitMaxRequests.toString(),
      'X-RateLimit-Remaining': rateLimitResult.remainingPoints.toString(),
      'X-RateLimit-Reset': new Date(Date.now() + rateLimitResult.msBeforeNext).toISOString(),
    });
    
    next();
  } catch (rateLimitResult) {
    const userId = req.auth?.userId || 'anonymous';
    logAuditEvent(createAuditEntry(
      userId,
      'rateLimit',
      'enforce',
      'denied',
      0,
      'Rate limit exceeded',
      req.ip
    ));

    res.status(429).json({
      jsonrpc: '2.0',
      id: null,
      error: {
        code: -32003,
        message: 'Rate limit exceeded',
        data: {
          retryAfter: Math.round((rateLimitResult as any).msBeforeNext / 1000),
          limit: config.rateLimitMaxRequests,
          windowMs: config.rateLimitWindowMs
        }
      }
    });
  }
}

/**
 * Middleware to check if the authenticated user has the required scope
 */
export function requireScope(requiredScope: 'read' | 'write') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32001,
          message: 'Authentication required'
        }
      });
      return;
    }

    if (!tokenAuth.hasScope(req.auth, requiredScope)) {
      logAuditEvent(createAuditEntry(
        req.auth.userId,
        'scope',
        'check',
        'denied',
        0,
        `Insufficient scope: required ${requiredScope}, has ${req.auth.scope}`,
        req.ip
      ));

      res.status(403).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32004,
          message: 'Insufficient scope',
          data: {
            required: requiredScope,
            current: req.auth.scope
          }
        }
      });
      return;
    }

    next();
  };
}