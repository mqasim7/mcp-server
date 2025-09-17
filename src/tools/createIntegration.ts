import { Request, Response } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { MCPRequest, MCPResponse, Tool, Integration } from '../types';
import { config } from '../utils/config';
import { logger, logAuditEvent, createAuditEntry } from '../utils/logger';

export const createIntegrationTool: Tool = {
  name: 'create_integration',
  description: 'Create and persist a new integration configuration',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Name of the integration',
        minLength: 1,
        maxLength: 100
      },
      type: {
        type: 'string',
        description: 'Type of integration (e.g., "webhook", "api", "database")',
        enum: ['webhook', 'api', 'database', 'file', 'custom']
      },
      config: {
        type: 'object',
        description: 'Configuration object for the integration',
        properties: {}
      }
    },
    required: ['name', 'type', 'config']
  }
};

interface CreateIntegrationParams {
  name: string;
  type: string;
  config: any;
}

async function loadIntegrations(): Promise<Integration[]> {
  try {
    const integrationsPath = path.resolve(config.integrationsPath);
    const data = await fs.readFile(integrationsPath, 'utf8');
    const integrations = JSON.parse(data);
    
    if (!Array.isArray(integrations)) {
      throw new Error('Integrations data is not an array');
    }
    
    return integrations as Integration[];
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      logger.info('Integrations file not found, creating new one');
      return [];
    }
    throw error;
  }
}

async function saveIntegrations(integrations: Integration[]): Promise<void> {
  const integrationsPath = path.resolve(config.integrationsPath);
  const dir = path.dirname(integrationsPath);
  
  // Ensure directory exists
  await fs.mkdir(dir, { recursive: true });
  
  // Write integrations to file
  await fs.writeFile(integrationsPath, JSON.stringify(integrations, null, 2), 'utf8');
}

function validateIntegrationConfig(type: string, config: any): void {
  // Basic validation based on type
  switch (type) {
    case 'webhook':
      if (!config.url || typeof config.url !== 'string') {
        throw new Error('Webhook integration requires a valid URL in config');
      }
      break;
    case 'api':
      if (!config.endpoint || typeof config.endpoint !== 'string') {
        throw new Error('API integration requires a valid endpoint in config');
      }
      break;
    case 'database':
      if (!config.connectionString || typeof config.connectionString !== 'string') {
        throw new Error('Database integration requires a valid connectionString in config');
      }
      break;
    case 'file':
      if (!config.path || typeof config.path !== 'string') {
        throw new Error('File integration requires a valid path in config');
      }
      break;
    case 'custom':
      // Custom integrations are flexible, just ensure config is an object
      if (typeof config !== 'object' || config === null) {
        throw new Error('Custom integration requires a config object');
      }
      break;
  }
}

export async function handleCreateIntegration(req: Request, res: Response): Promise<void> {
  const startTime = Date.now();
  const mcpRequest = req.body as MCPRequest;
  
  try {
    const params: CreateIntegrationParams = mcpRequest.params;
    
    // Validate required parameters
    if (!params.name || !params.type || !params.config) {
      throw new Error('Missing required parameters: name, type, and config are required');
    }

    // Validate parameter types and constraints
    if (typeof params.name !== 'string' || params.name.length === 0 || params.name.length > 100) {
      throw new Error('Name must be a non-empty string with maximum length of 100');
    }

    if (!['webhook', 'api', 'database', 'file', 'custom'].includes(params.type)) {
      throw new Error('Type must be one of: webhook, api, database, file, custom');
    }

    // Validate integration-specific configuration
    validateIntegrationConfig(params.type, params.config);

    // Load existing integrations
    const integrations = await loadIntegrations();

    // Check for duplicate names for the same user
    const existingIntegration = integrations.find(
      integration => 
        integration.name === params.name && 
        integration.userId === req.auth!.userId
    );

    if (existingIntegration) {
      throw new Error(`Integration with name '${params.name}' already exists for this user`);
    }

    // Create new integration
    const newIntegration: Integration = {
      id: randomUUID(),
      name: params.name,
      type: params.type,
      config: params.config,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      userId: req.auth!.userId
    };

    // Add to integrations array
    integrations.push(newIntegration);

    // Save to file
    await saveIntegrations(integrations);

    const result = {
      integration: newIntegration,
      message: 'Integration created successfully'
    };

    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: mcpRequest.id,
      result
    };

    const latency = Date.now() - startTime;
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'create_integration',
      'execute',
      'success',
      latency,
      undefined,
      req.ip
    ));

    logger.info('Integration created successfully', {
      userId: req.auth!.userId,
      integrationId: newIntegration.id,
      integrationName: newIntegration.name,
      integrationType: newIntegration.type,
      latency
    });

    res.json(response);

  } catch (error) {
    const latency = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'create_integration',
      'execute',
      'error',
      latency,
      errorMessage,
      req.ip
    ));

    logger.error('Create integration execution failed', {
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