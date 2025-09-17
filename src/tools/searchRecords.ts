import { Request, Response } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { MCPRequest, MCPResponse, Tool, Record } from '../types';
import { config } from '../utils/config';
import { logger, logAuditEvent, createAuditEntry } from '../utils/logger';

export const searchRecordsTool: Tool = {
  name: 'search_records',
  description: 'Search through local dataset records with optional filters',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search query to match against record names and descriptions'
      },
      category: {
        type: 'string',
        description: 'Filter by category'
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Filter by tags (AND operation)'
      },
      limit: {
        type: 'number',
        description: 'Maximum number of records to return',
        minimum: 1,
        maximum: 100,
        default: 10
      }
    },
    required: []
  }
};

interface SearchParams {
  query?: string;
  category?: string;
  tags?: string[];
  limit?: number;
}

async function loadRecords(): Promise<Record[]> {
  try {
    const recordsPath = path.resolve(config.recordsPath);
    const data = await fs.readFile(recordsPath, 'utf8');
    const records = JSON.parse(data);
    
    if (!Array.isArray(records)) {
      throw new Error('Records data is not an array');
    }
    
    return records as Record[];
  } catch (error) {
    if ((error as any).code === 'ENOENT') {
      logger.warn('Records file not found, returning empty array');
      return [];
    }
    throw error;
  }
}

function searchRecords(records: Record[], params: SearchParams): Record[] {
  let filtered = records;

  // Text search
  if (params.query) {
    const query = params.query.toLowerCase();
    filtered = filtered.filter(record => 
      record.name.toLowerCase().includes(query) ||
      record.description.toLowerCase().includes(query)
    );
  }

  // Category filter
  if (params.category) {
    filtered = filtered.filter(record => 
      record.category.toLowerCase() === params.category!.toLowerCase()
    );
  }

  // Tags filter (AND operation)
  if (params.tags && params.tags.length > 0) {
    filtered = filtered.filter(record => 
      params.tags!.every(tag => 
        record.tags.some(recordTag => 
          recordTag.toLowerCase() === tag.toLowerCase()
        )
      )
    );
  }

  // Apply limit
  const limit = params.limit || 10;
  return filtered.slice(0, limit);
}

export async function handleSearchRecords(req: Request, res: Response): Promise<void> {
  const startTime = Date.now();
  const mcpRequest = req.body as MCPRequest;
  
  try {
    const params: SearchParams = mcpRequest.params || {};
    
    // Validate parameters
    if (params.limit && (params.limit < 1 || params.limit > 100)) {
      throw new Error('Limit must be between 1 and 100');
    }

    const records = await loadRecords();
    const results = searchRecords(records, params);

    const result = {
      records: results,
      total: results.length,
      query: params.query,
      filters: {
        category: params.category,
        tags: params.tags
      }
    };

    const response: MCPResponse = {
      jsonrpc: '2.0',
      id: mcpRequest.id,
      result
    };

    const latency = Date.now() - startTime;
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'search_records',
      'execute',
      'success',
      latency,
      undefined,
      req.ip
    ));

    logger.info('Search records executed successfully', {
      userId: req.auth!.userId,
      resultsCount: results.length,
      query: params.query,
      latency
    });

    res.json(response);

  } catch (error) {
    const latency = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    logAuditEvent(createAuditEntry(
      req.auth!.userId,
      'search_records',
      'execute',
      'error',
      latency,
      errorMessage,
      req.ip
    ));

    logger.error('Search records execution failed', {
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