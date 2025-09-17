import { Request, Response } from 'express';
import { MCPRequest, MCPResponse, Tool } from '../types';
import { logger, logAuditEvent, createAuditEntry } from '../utils/logger';

export const pingTool: Tool = {
  name: 'ping',
  description: 'Returns server status and current timestamp',
  inputSchema: {
    type: 'object',
    properties: {},
    required: []
  }
};

export async function handlePing(req: Request, res: Response): Promise<void> {
  const startTime = Date.now();
  const mcpRequest = req.body as MCPRequest;
  
  try {
    const result = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      serverTime: Date.now(),
      uptime: process.uptime(),
      version: '1.0.0'
    };

    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: mcpRequest.id,
      result
    };

    const latency = Date.now() - startTime;
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'ping',
      'execute',
      'success',
      latency,
      undefined,
      req.ip
    ));

    logger.info('Ping executed successfully', {
      userId: req.auth!.userId,
      latency
    });

    res.json(response);

  } catch (error) {
    const latency = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'ping',
      'execute',
      'error',
      latency,
      errorMessage,
      req.ip
    ));

    logger.error('Ping execution failed', {
      userId: req.auth!.userId,
      error: errorMessage,
      latency
    });

    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: mcpRequest.id,
      error: {
        code: -32603,
        message: 'Internal error',
        data: { error: errorMessage }
      }
    };

    res.status(500).json(response);
  }
}