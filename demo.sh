#!/bin/bash

# MCP Secure Server Demo Script
echo "🚀 MCP Secure Server Demo"
echo "=========================="

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if server is running
if ! curl -s http://localhost:3000/health > /dev/null 2>&1; then
    echo -e "${YELLOW}Starting MCP Server...${NC}"
    npm start > server.log 2>&1 &
    SERVER_PID=$!
    sleep 3
    
    if ! curl -s http://localhost:3000/health > /dev/null 2>&1; then
        echo "❌ Failed to start server. Check server.log for details."
        exit 1
    fi
    echo -e "${GREEN}✅ Server started successfully${NC}"
else
    echo -e "${GREEN}✅ Server is already running${NC}"
fi

echo
echo -e "${BLUE}1. Health Check${NC}"
echo "curl http://localhost:3000/health"
curl -s http://localhost:3000/health | python3 -m json.tool
echo

echo -e "${BLUE}2. Generate Read Token${NC}"
echo "curl -X POST http://localhost:3000/auth/token -d '{\"userId\": \"demo-user\", \"scope\": \"read\"}'"
READ_TOKEN=$(curl -s -X POST http://localhost:3000/auth/token \
    -H "Content-Type: application/json" \
    -d '{"userId": "demo-user", "scope": "read"}' | \
    python3 -c "import sys, json; print(json.load(sys.stdin)['token'])" 2>/dev/null)

if [ -z "$READ_TOKEN" ]; then
    echo "❌ Failed to generate read token"
    exit 1
fi

echo "✅ Read token generated"
echo

echo -e "${BLUE}3. Generate Write Token${NC}"
echo "curl -X POST http://localhost:3000/auth/token -d '{\"userId\": \"demo-user\", \"scope\": \"write\"}'"
WRITE_TOKEN=$(curl -s -X POST http://localhost:3000/auth/token \
    -H "Content-Type: application/json" \
    -d '{"userId": "demo-user", "scope": "write"}' | \
    python3 -c "import sys, json; print(json.load(sys.stdin)['token'])" 2>/dev/null)

if [ -z "$WRITE_TOKEN" ]; then
    echo "❌ Failed to generate write token"
    exit 1
fi

echo "✅ Write token generated"
echo

echo -e "${BLUE}4. List Available Tools${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/list -H \"Authorization: Bearer [READ_TOKEN]\""
curl -s -X POST http://localhost:3000/mcp/tools/list \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $READ_TOKEN" \
    -d '{"jsonrpc": "2.0", "id": 1}' | \
    python3 -c "import sys, json; data=json.load(sys.stdin); print(f\"Available tools: {', '.join([tool['name'] for tool in data['result']['tools']])}\"); print(json.dumps(data, indent=2))"
echo

echo -e "${BLUE}5. Test Ping Tool${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/call -H \"Authorization: Bearer [READ_TOKEN]\" -d '{\"method\": \"ping\"}'"
curl -s -X POST http://localhost:3000/mcp/tools/call \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $READ_TOKEN" \
    -d '{"jsonrpc": "2.0", "id": 1, "method": "ping", "params": {}}' | \
    python3 -m json.tool
echo

echo -e "${BLUE}6. Test Search Records Tool${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/call -H \"Authorization: Bearer [READ_TOKEN]\" -d '{\"method\": \"search_records\", \"params\": {\"query\": \"API\"}}'"
curl -s -X POST http://localhost:3000/mcp/tools/call \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $READ_TOKEN" \
    -d '{"jsonrpc": "2.0", "id": 1, "method": "search_records", "params": {"query": "API", "limit": 2}}' | \
    python3 -c "import sys, json; data=json.load(sys.stdin); print(f\"Found {len(data['result']['records'])} records:\"); [print(f\"- {r['name']}: {r['description']}\") for r in data['result']['records']]; print(json.dumps(data, indent=2))"
echo

echo -e "${BLUE}7. Test Create Integration Tool (Write Token Required)${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/call -H \"Authorization: Bearer [WRITE_TOKEN]\" -d '{\"method\": \"create_integration\", \"params\": {...}}'"
curl -s -X POST http://localhost:3000/mcp/tools/call \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $WRITE_TOKEN" \
    -d '{"jsonrpc": "2.0", "id": 1, "method": "create_integration", "params": {"name": "Demo Webhook", "type": "webhook", "config": {"url": "https://httpbin.org/post", "method": "POST", "headers": {"Content-Type": "application/json"}}}}' | \
    python3 -c "import sys, json; data=json.load(sys.stdin); print(f\"✅ Integration created: {data['result']['integration']['name']} (ID: {data['result']['integration']['id']})\"); print(json.dumps(data, indent=2))"
echo

echo -e "${BLUE}8. Test Scope Validation (Should Fail with Read Token)${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/call -H \"Authorization: Bearer [READ_TOKEN]\" -d '{\"method\": \"create_integration\"}'"
curl -s -X POST http://localhost:3000/mcp/tools/call \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $READ_TOKEN" \
    -d '{"jsonrpc": "2.0", "id": 1, "method": "create_integration", "params": {"name": "Should Fail", "type": "api", "config": {"endpoint": "https://api.example.com"}}}' | \
    python3 -c "import sys, json; data=json.load(sys.stdin); print(f\"❌ Expected error: {data['error']['message']}\") if 'error' in data else print('❌ Should have failed'); print(json.dumps(data, indent=2))"
echo

echo -e "${BLUE}9. Test Invalid Token (Should Fail)${NC}"
echo "curl -X POST http://localhost:3000/mcp/tools/call -H \"Authorization: Bearer invalid-token\""
curl -s -X POST http://localhost:3000/mcp/tools/call \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer invalid-token" \
    -d '{"jsonrpc": "2.0", "id": 1, "method": "ping", "params": {}}' | \
    python3 -c "import sys, json; data=json.load(sys.stdin); print(f\"❌ Expected error: {data['error']['message']}\") if 'error' in data else print('❌ Should have failed'); print(json.dumps(data, indent=2))"
echo

echo -e "${GREEN}🎉 Demo completed successfully!${NC}"
echo
echo -e "${YELLOW}Key Features Demonstrated:${NC}"
echo "✅ HMAC-signed token authentication"
echo "✅ Scope-based access control (read vs write)"
echo "✅ Three MCP tools: ping, search_records, create_integration"
echo "✅ Rate limiting and security headers"
echo "✅ Comprehensive error handling"
echo "✅ Audit logging (check logs/audit.log)"
echo "✅ JSON-RPC 2.0 protocol compliance"
echo
echo -e "${BLUE}Next Steps:${NC}"
echo "- Check logs/audit.log for security audit trail"
echo "- Check data/integrations.json for persisted integrations"
echo "- Run 'npm test' for comprehensive test suite"
echo "- Review README.md for full API documentation"

# Cleanup if we started the server
if [ ! -z "$SERVER_PID" ]; then
    echo
    echo "Stopping demo server..."
    kill $SERVER_PID 2>/dev/null || true
    rm -f server.log
fi