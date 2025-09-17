import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../utils/config';
import { TokenPayload, AuthenticatedRequest } from '../types';
import { logger } from '../utils/logger';

export class TokenAuthenticator {
  private readonly jwtSecret: string;
  private readonly hmacSecret: string;
  private readonly tokenExpiry: number;
  private readonly maxTokenAgeMinutes: number;

  constructor() {
    this.jwtSecret = config.jwtSecret;
    this.hmacSecret = config.hmacSecret;
    this.tokenExpiry = config.tokenExpiry;
    this.maxTokenAgeMinutes = config.maxTokenAgeMinutes;
  }

  /**
   * Generate a signed token with HMAC signature
   */
  generateToken(userId: string, scope: 'read' | 'write'): string {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + this.tokenExpiry;

    // Create base payload
    const basePayload = {
      userId,
      scope,
      iat: now,
      exp,
    };

    // Create HMAC signature of the base payload
    const payloadString = JSON.stringify(basePayload);
    const signature = crypto
      .createHmac('sha256', this.hmacSecret)
      .update(payloadString)
      .digest('hex');

    // Add signature to payload
    const fullPayload: TokenPayload = {
      ...basePayload,
      signature,
    };

    // Sign with JWT
    return jwt.sign(fullPayload, this.jwtSecret, { algorithm: 'HS256' });
  }

  /**
   * Validate and decode a token
   */
  validateToken(token: string): AuthenticatedRequest | null {
    try {
      // Verify JWT signature first
      const decoded = jwt.verify(token, this.jwtSecret) as TokenPayload;

      // Validate token structure
      if (!decoded.userId || !decoded.scope || !decoded.signature || !decoded.iat || !decoded.exp) {
        logger.warn('Invalid token structure', { userId: decoded.userId });
        return null;
      }

      // Check if token has expired
      const now = Math.floor(Date.now() / 1000);
      if (decoded.exp < now) {
        logger.warn('Token expired', { userId: decoded.userId, exp: decoded.exp, now });
        return null;
      }

      // Verify HMAC signature
      const basePayload = {
        userId: decoded.userId,
        scope: decoded.scope,
        iat: decoded.iat,
        exp: decoded.exp,
      };
      const expectedSignature = crypto
        .createHmac('sha256', this.hmacSecret)
        .update(JSON.stringify(basePayload))
        .digest('hex');

      if (decoded.signature !== expectedSignature) {
        logger.warn('HMAC signature mismatch', { userId: decoded.userId });
        return null;
      }

      // Check timestamp freshness (prevent replay attacks)
      const tokenAgeMinutes = (now - decoded.iat) / 60;
      if (tokenAgeMinutes > this.maxTokenAgeMinutes) {
        logger.warn('Token too old', { 
          userId: decoded.userId, 
          ageMinutes: tokenAgeMinutes,
          maxAge: this.maxTokenAgeMinutes 
        });
        return null;
      }

      return {
        token,
        scope: decoded.scope,
        userId: decoded.userId,
        timestamp: decoded.iat,
      };

    } catch (error) {
      logger.warn('Token validation failed', { error: error instanceof Error ? error.message : 'Unknown error' });
      return null;
    }
  }

  /**
   * Check if a token has the required scope
   */
  hasScope(authRequest: AuthenticatedRequest, requiredScope: 'read' | 'write'): boolean {
    if (requiredScope === 'read') {
      // Both read and write scopes can access read operations
      return authRequest.scope === 'read' || authRequest.scope === 'write';
    }
    
    if (requiredScope === 'write') {
      // Only write scope can access write operations
      return authRequest.scope === 'write';
    }

    return false;
  }

  /**
   * Generate a token ID for rate limiting (consistent hash of token)
   */
  getTokenId(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex').substring(0, 16);
  }
}