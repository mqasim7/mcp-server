import request from 'supertest';
import app from '../index';
import { TokenAuthenticator } from '../auth/tokenAuth';
import fs from 'fs/promises';
import path from 'path';

describe('MCP Server Integration Tests', () => {
  let tokenAuth: TokenAuthenticator;
  let readToken: string;
  let writeToken: string;

  beforeAll(async () => {
    tokenAuth = new TokenAuthenticator();
    readToken = tokenAuth.generateToken('test-user', 'read');
    writeToken = tokenAuth.generateToken('test-user', 'write');
    
    // Ensure test data directories exist
    await fs.mkdir(path.join(process.cwd(), 'data'), { recursive: true });
    await fs.mkdir(path.join(process.cwd(), 'logs'), { recursive: true });
  });

  afterAll(async () => {
    // Clean up test files if needed
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeTruthy();
      expect(response.body.version).toBeTruthy();
    });
  });

  describe('Token Generation', () => {
    it('should generate a read token', async () => {
      const response = await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          scope: 'read'
        })
        .expect(200);

      expect(response.body.token).toBeTruthy();
      expect(response.body.userId).toBe('test-user');
      expect(response.body.scope).toBe('read');
    });

    it('should generate a write token', async () => {
      const response = await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          scope: 'write'
        })
        .expect(200);

      expect(response.body.token).toBeTruthy();
      expect(response.body.scope).toBe('write');
    });

    it('should reject invalid scope', async () => {
      await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          scope: 'invalid'
        })
        .expect(400);
    });

    it('should reject missing fields', async () => {
      await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user'
          // Missing scope
        })
        .expect(400);
    });
  });

  describe('Authentication Middleware', () => {
    it('should reject requests without authorization header', async () => {
      await request(app)
        .post('/mcp/tools/list')
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list'
        })
        .expect(401);
    });

    it('should reject requests with invalid token', async () => {
      await request(app)
        .post('/mcp/tools/list')
        .set('Authorization', 'Bearer invalid-token')
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list'
        })
        .expect(401);
    });

    it('should accept requests with valid token', async () => {
      await request(app)
        .post('/mcp/tools/list')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list'
        })
        .expect(200);
    });
  });

  describe('Tools Listing', () => {
    it('should list available tools', async () => {
      const response = await request(app)
        .post('/mcp/tools/list')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list'
        })
        .expect(200);

      expect(response.body.jsonrpc).toBe('2.0');
      expect(response.body.id).toBe(1);
      expect(response.body.result.tools).toHaveLength(3);
      
      const toolNames = response.body.result.tools.map((tool: any) => tool.name);
      expect(toolNames).toContain('ping');
      expect(toolNames).toContain('search_records');
      expect(toolNames).toContain('create_integration');
    });
  });

  describe('Ping Tool', () => {
    it('should execute ping with read token', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
          params: {}
        })
        .expect(200);

      expect(response.body.jsonrpc).toBe('2.0');
      expect(response.body.result.status).toBe('ok');
      expect(response.body.result.timestamp).toBeTruthy();
      expect(response.body.result.uptime).toBeDefined();
    });

    it('should execute ping with write token', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${writeToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'ping',
          params: {}
        })
        .expect(200);

      expect(response.body.result.status).toBe('ok');
    });
  });

  describe('Search Records Tool', () => {
    it('should search records with read token', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'search_records',
          params: {
            query: 'API',
            limit: 5
          }
        })
        .expect(200);

      expect(response.body.result).toBeDefined();
      expect(response.body.result.records).toBeDefined();
      expect(response.body.result.total).toBeDefined();
    });

    it('should search records with write token', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${writeToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'search_records',
          params: {
            category: 'Security'
          }
        })
        .expect(200);

      expect(response.body.result).toBeDefined();
    });

    it('should validate limit parameter', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'search_records',
          params: {
            limit: 101 // Over the maximum
          }
        })
        .expect(500);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Create Integration Tool', () => {
    it('should create integration with write token', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${writeToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'create_integration',
          params: {
            name: 'Test Webhook',
            type: 'webhook',
            config: {
              url: 'https://example.com/webhook',
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              }
            }
          }
        })
        .expect(200);

      expect(response.body.result.integration).toBeDefined();
      expect(response.body.result.integration.name).toBe('Test Webhook');
      expect(response.body.result.integration.type).toBe('webhook');
      expect(response.body.result.integration.id).toBeTruthy();
    });

    it('should reject create integration with read token', async () => {
      await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'create_integration',
          params: {
            name: 'Test Integration',
            type: 'api',
            config: {
              endpoint: 'https://api.example.com'
            }
          }
        })
        .expect(403);
    });

    it('should validate required parameters', async () => {
      await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${writeToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'create_integration',
          params: {
            name: 'Invalid Integration'
            // Missing type and config
          }
        })
        .expect(500);
    });

    it('should validate integration type', async () => {
      await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${writeToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'create_integration',
          params: {
            name: 'Invalid Integration',
            type: 'invalid_type',
            config: {}
          }
        })
        .expect(500);
    });
  });

  describe('Rate Limiting', () => {
    it('should include rate limit headers', async () => {
      const response = await request(app)
        .post('/mcp/tools/list')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1
        })
        .expect(200);

      expect(response.headers['x-ratelimit-limit']).toBeDefined();
      expect(response.headers['x-ratelimit-remaining']).toBeDefined();
      expect(response.headers['x-ratelimit-reset']).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should return proper error for unknown method', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'unknown_method',
          params: {}
        })
        .expect(404);

      expect(response.body.error.code).toBe(-32601);
      expect(response.body.error.message).toBe('Method not found');
    });

    it('should return proper error for missing method', async () => {
      const response = await request(app)
        .post('/mcp/tools/call')
        .set('Authorization', `Bearer ${readToken}`)
        .send({
          jsonrpc: '2.0',
          id: 1
          // Missing method
        })
        .expect(400);

      expect(response.body.error.code).toBe(-32600);
    });

    it('should handle 404 for unknown endpoints', async () => {
      const response = await request(app)
        .get('/unknown-endpoint')
        .expect(404);

      expect(response.body.error.code).toBe(-32601);
      expect(response.body.error.message).toBe('Endpoint not found');
    });
  });
});