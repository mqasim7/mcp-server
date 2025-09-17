import { TokenAuthenticator } from '../auth/tokenAuth';
import jwt from 'jsonwebtoken';
import { config } from '../utils/config';

describe('TokenAuthenticator', () => {
  let tokenAuth: TokenAuthenticator;

  beforeEach(() => {
    tokenAuth = new TokenAuthenticator();
  });

  describe('generateToken', () => {
    it('should generate a valid token with correct payload', () => {
      const token = tokenAuth.generateToken('user123', 'read');
      expect(token).toBeTruthy();
      
      const decoded = jwt.verify(token, config.jwtSecret) as any;
      expect(decoded.userId).toBe('user123');
      expect(decoded.scope).toBe('read');
      expect(decoded.signature).toBeTruthy();
      expect(decoded.iat).toBeTruthy();
      expect(decoded.exp).toBeTruthy();
    });

    it('should generate different tokens for different users', () => {
      const token1 = tokenAuth.generateToken('user1', 'read');
      const token2 = tokenAuth.generateToken('user2', 'read');
      expect(token1).not.toBe(token2);
    });

    it('should generate different tokens for different scopes', () => {
      const token1 = tokenAuth.generateToken('user1', 'read');
      const token2 = tokenAuth.generateToken('user1', 'write');
      expect(token1).not.toBe(token2);
    });
  });

  describe('validateToken', () => {
    it('should validate a valid token', () => {
      const token = tokenAuth.generateToken('user123', 'write');
      const authRequest = tokenAuth.validateToken(token);
      
      expect(authRequest).toBeTruthy();
      expect(authRequest!.userId).toBe('user123');
      expect(authRequest!.scope).toBe('write');
      expect(authRequest!.token).toBe(token);
    });

    it('should reject invalid tokens', () => {
      const authRequest = tokenAuth.validateToken('invalid-token');
      expect(authRequest).toBeNull();
    });

    it('should reject tokens with invalid JWT signature', () => {
      const token = tokenAuth.generateToken('user123', 'read');
      const tamperedToken = token + 'tampered';
      const authRequest = tokenAuth.validateToken(tamperedToken);
      expect(authRequest).toBeNull();
    });

    it('should reject tokens with invalid HMAC signature', () => {
      // Create a token with valid JWT but invalid HMAC
      const payload = {
        userId: 'user123',
        scope: 'read',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        signature: 'invalid-hmac-signature'
      };
      const invalidToken = jwt.sign(payload, config.jwtSecret);
      
      const authRequest = tokenAuth.validateToken(invalidToken);
      expect(authRequest).toBeNull();
    });

    it('should reject expired tokens', () => {
      // Create an expired token
      const payload = {
        userId: 'user123',
        scope: 'read',
        iat: Math.floor(Date.now() / 1000) - 7200,
        exp: Math.floor(Date.now() / 1000) - 3600,
        signature: 'some-signature'
      };
      const expiredToken = jwt.sign(payload, config.jwtSecret);
      
      const authRequest = tokenAuth.validateToken(expiredToken);
      expect(authRequest).toBeNull();
    });

    it('should reject tokens that are too old (replay attack protection)', () => {
      // Create a token with an old timestamp
      const oldTimestamp = Math.floor(Date.now() / 1000) - (10 * 60); // 10 minutes ago
      const payload = {
        userId: 'user123',
        scope: 'read',
        iat: oldTimestamp,
        exp: oldTimestamp + 3600,
        signature: 'dummy-signature'
      };
      
      // Create HMAC signature for the old payload
      const crypto = require('crypto');
      const hmacSecret = require('../utils/config').config.hmacSecret;
      const basePayload = {
        userId: payload.userId,
        scope: payload.scope,
        iat: payload.iat,
        exp: payload.exp
      };
      const signature = crypto
        .createHmac('sha256', hmacSecret)
        .update(JSON.stringify(basePayload))
        .digest('hex');
      
      payload.signature = signature;
      
      const jwt = require('jsonwebtoken');
      const jwtSecret = require('../utils/config').config.jwtSecret;
      const oldToken = jwt.sign(payload, jwtSecret);
      
      const authRequest = tokenAuth.validateToken(oldToken);
      expect(authRequest).toBeNull();
    });

    it('should reject tokens with missing required fields', () => {
      const payload = {
        userId: 'user123',
        // Missing scope, signature, iat, exp
      };
      const invalidToken = jwt.sign(payload, config.jwtSecret);
      
      const authRequest = tokenAuth.validateToken(invalidToken);
      expect(authRequest).toBeNull();
    });
  });

  describe('hasScope', () => {
    it('should allow read scope for read operations', () => {
      const authRequest = {
        token: 'token',
        userId: 'user123',
        scope: 'read' as const,
        timestamp: Date.now()
      };
      
      expect(tokenAuth.hasScope(authRequest, 'read')).toBe(true);
    });

    it('should allow write scope for read operations', () => {
      const authRequest = {
        token: 'token',
        userId: 'user123',
        scope: 'write' as const,
        timestamp: Date.now()
      };
      
      expect(tokenAuth.hasScope(authRequest, 'read')).toBe(true);
    });

    it('should not allow read scope for write operations', () => {
      const authRequest = {
        token: 'token',
        userId: 'user123',
        scope: 'read' as const,
        timestamp: Date.now()
      };
      
      expect(tokenAuth.hasScope(authRequest, 'write')).toBe(false);
    });

    it('should allow write scope for write operations', () => {
      const authRequest = {
        token: 'token',
        userId: 'user123',
        scope: 'write' as const,
        timestamp: Date.now()
      };
      
      expect(tokenAuth.hasScope(authRequest, 'write')).toBe(true);
    });
  });

  describe('getTokenId', () => {
    it('should generate consistent token IDs', () => {
      const token = 'test-token';
      const id1 = tokenAuth.getTokenId(token);
      const id2 = tokenAuth.getTokenId(token);
      
      expect(id1).toBe(id2);
      expect(id1).toHaveLength(16);
    });

    it('should generate different IDs for different tokens', () => {
      const id1 = tokenAuth.getTokenId('token1');
      const id2 = tokenAuth.getTokenId('token2');
      
      expect(id1).not.toBe(id2);
    });
  });
});