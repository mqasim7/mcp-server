import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config, validateConfig } from './utils/config';
import { logger } from './utils/logger';
import { authenticateToken, enforceRateLimit, requireScope } from './middleware/auth';
import { handlePing, pingTool } from './tools/ping';
import { handleSearchRecords, searchRecordsTool } from './tools/searchRecords';
import { handleCreateIntegration, createIntegrationTool } from './tools/createIntegration';
import { TokenAuthenticator } from './auth/tokenAuth';
import { MCPResponse, Tool } from './types';

const app = express();
const tokenAuth = new TokenAuthenticator();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check endpoint (no auth required)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Token generation endpoint (for demo purposes)
app.post('/auth/token', (req, res) => {
  try {
    const { userId, scope } = req.body;
    
    if (!userId || !scope) {
      return res.status(400).json({
        error: 'Missing required fields: userId and scope'
      });
    }

    if (!['read', 'write'].includes(scope)) {
      return res.status(400).json({
        error: 'Scope must be either "read" or "write"'
      });
    }

    const token = tokenAuth.generateToken(userId, scope);
    
    logger.info('Token generated', { userId, scope });
    
    res.json({
      token,
      userId,
      scope,
      expiresIn: config.tokenExpiry
    });

  } catch (error) {
    logger.error('Token generation failed', { error });
    res.status(500).json({
      error: 'Failed to generate token'
    });
  }
});

// MCP Protocol endpoints
app.use('/mcp', authenticateToken, enforceRateLimit);

// Tools listing endpoint
app.post('/mcp/tools/list', (req, res) => {
  const tools: Tool[] = [
    pingTool,
    searchRecordsTool,
    createIntegrationTool
  ];

  const response: MCPResponse = {
    jsonrpc: '2.0',
    id: req.body.id,
    result: {
      tools
    }
  };

  res.json(response);
});

// Tool execution endpoints
app.post('/mcp/tools/call', async (req, res) => {
  const { method } = req.body;

  if (!method) {
    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: req.body.id,
      error: {
        code: -32600,
        message: 'Invalid Request',
        data: { message: 'Missing method parameter' }
      }
    };
    return res.status(400).json(response);
  }

  try {
    switch (method) {
      case 'ping':
        return await handlePing(req, res);
      
      case 'search_records':
        // Read scope required
        return requireScope('read')(req, res, () => handleSearchRecords(req, res));
      
      case 'create_integration':
        // Write scope required
        return requireScope('write')(req, res, () => handleCreateIntegration(req, res));
      
      default:
        const response: MCPResponse = {
          jsonrpc: '2.0',
          id: req.body.id,
          error: {
            code: -32601,
            message: 'Method not found',
            data: { method }
          }
        };
        return res.status(404).json(response);
    }
  } catch (error) {
    logger.error('Tool execution error', { method, error });
    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: req.body.id,
      error: {
        code: -32603,
        message: 'Internal error'
      }
    };
    res.status(500).json(response);
  }
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err });
  
  const response: MCPResponse = {
    jsonrpc: '2.0',
    id: null,
    error: {
      code: -32603,
      message: 'Internal server error'
    }
  };
  
  res.status(500).json(response);
});

// 404 handler
app.use((req, res) => {
  const response: MCPResponse = {
    jsonrpc: '2.0',
    id: null,
    error: {
      code: -32601,
      message: 'Endpoint not found',
      data: { path: req.path }
    }
  };
  
  res.status(404).json(response);
});

// Start server
async function startServer() {
  try {
    // Validate configuration
    validateConfig();
    
    // Ensure data and log directories exist
    const fs = await import('fs/promises');
    await fs.mkdir('data', { recursive: true });
    await fs.mkdir('logs', { recursive: true });
    
    const server = app.listen(config.port, () => {
      logger.info(`MCP Server started`, {
        port: config.port,
        nodeEnv: config.nodeEnv,
        version: '1.0.0'
      });
      
      console.log(`🚀 MCP Server running on http://localhost:${config.port}`);
      console.log(`📚 API Documentation:`);
      console.log(`   - Health Check: GET /health`);
      console.log(`   - Generate Token: POST /auth/token`);
      console.log(`   - List Tools: POST /mcp/tools/list`);
      console.log(`   - Call Tool: POST /mcp/tools/call`);
      console.log(`🔐 Security features enabled: HMAC auth, rate limiting, audit logging`);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      server.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

export default app;