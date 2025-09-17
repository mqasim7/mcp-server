export interface MCPRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: any;
}

export interface MCPResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: any;
  error?: MCPError;
}

export interface MCPError {
  code: number;
  message: string;
  data?: any;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: { [key: string]: any };
    required?: string[];
  };
}

export interface AuthenticatedRequest {
  token: string;
  scope: 'read' | 'write';
  userId: string;
  timestamp: number;
}

export interface TokenPayload {
  userId: string;
  scope: 'read' | 'write';
  iat: number;
  exp: number;
  signature: string;
}

export interface RateLimitInfo {
  totalHits: number;
  totalRequests: number;
  remainingPoints: number;
  msBeforeNext: number;
}

export interface AuditLogEntry {
  timestamp: string;
  userId: string;
  tool: string;
  method: string;
  status: 'success' | 'error' | 'denied';
  latency: number;
  error?: string;
  ip?: string;
}

export interface Record {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  data: any;
  createdAt: string;
  updatedAt: string;
}

export interface Integration {
  id: string;
  name: string;
  type: string;
  config: any;
  createdAt: string;
  updatedAt: string;
  userId: string;
}

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  jwtSecret: string;
  hmacSecret: string;
  tokenExpiry: number;
  maxTokenAgeMinutes: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  dbPath: string;
  integrationsPath: string;
  recordsPath: string;
  logLevel: string;
  logFile: string;
  auditLogFile: string;
}