# MCP Secure Server - Postman Collection

This directory contains comprehensive Postman collection files for testing the MCP Secure Server API.

## Files

- `MCP-Secure-Server.postman_collection.json` - Complete API collection with requests and tests
- `MCP-Server-Environment.postman_environment.json` - Environment variables for the collection  
- `README.md` - This documentation file

## Quick Setup

1. **Import Collection**: In Postman, click `Import` → select `MCP-Secure-Server.postman_collection.json`
2. **Import Environment**: Import `MCP-Server-Environment.postman_environment.json`
3. **Set Environment**: Select "MCP Server Environment" from the environment dropdown
4. **Update Base URL**: Set `base_url` variable to your server URL (default: `http://localhost:3000`)

## Features

### 🔐 Authentication
- Token generation for read and write scopes
- Automatic token management via collection variables
- Invalid token testing scenarios

### 🛠️ Tool Testing
- List available tools
- Ping functionality
- Search records with various filters
- Create integration endpoints

### ✅ Comprehensive Testing
- Response validation with built-in assertions
- Error handling scenarios
- Performance monitoring
- Status code verification

## Testing Scenarios

The collection includes tests for:

✓ **Positive Scenarios**
- Valid token generation
- Successful tool calls
- Proper response formats
- Data validation

✓ **Error Handling**
- Invalid/expired tokens
- Missing required fields
- Insufficient permissions
- Server errors

✓ **Edge Cases**
- Empty payloads
- Invalid parameters
- Rate limiting scenarios
- Malformed requests

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `base_url` | Server base URL | `http://localhost:3000` |
| `read_token` | Read scope token | Auto-generated |
| `write_token` | Write scope token | Auto-generated |
| `test_user_id` | Test user identifier | `test-user-123` |
| `api_timeout` | Request timeout (ms) | `5000` |

## Usage Examples

### 1. Generate Tokens
Run "Generate Read Token" and "Generate Write Token" requests first. Tokens are automatically stored in collection variables.

### 2. Test Tool Listing
Use "List Available Tools" to see all available MCP tools.

### 3. Search Records
Try different search scenarios:
- Search by query
- Filter by type
- Limit results
- Test empty results

### 4. Create Integration
Test integration creation with various payloads and validation.

## Test Assertions

Each request includes comprehensive tests:

```javascript
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});

pm.test("Response has required fields", function () {
    const response = pm.response.json();
    pm.expect(response).to.have.property('success');
});
```

## Troubleshooting

### Common Issues

**Token Errors**
- Ensure tokens are generated first
- Check token expiration
- Verify correct scope usage

**Connection Issues**
- Verify server is running
- Check base_url in environment
- Confirm port accessibility

**Test Failures**
- Review response body in test results
- Check server logs for errors
- Validate request parameters

### Debug Tips

1. **Enable Console Logging**: Add `console.log()` statements in test scripts
2. **Check Environment**: Verify all variables are set correctly
3. **Monitor Network**: Use Postman's network tab to debug requests
4. **Server Logs**: Check your MCP server logs for detailed error information

## Contributing

When adding new requests:

1. Include comprehensive tests
2. Add proper descriptions
3. Use collection variables for reusable data
4. Follow existing naming conventions
5. Document any new environment variables

## Support

For issues with this Postman collection:

1. Check this README for common solutions
2. Verify your server is running correctly
3. Review the main project README for setup instructions
4. Check environment variable configuration

## Collection Structure

```
📁 MCP Secure Server/
├── 🔐 Authentication/
│   ├── Generate Read Token
│   ├── Generate Write Token
│   └── Invalid Token Test
├── 🛠️ MCP Tools/
│   ├── List Available Tools
│   ├── Ping Tool
│   ├── Search Records
│   └── Create Integration
└── ❌ Error Scenarios/
    ├── Missing Fields
    ├── Invalid Permissions
    └── Server Errors
```

This collection provides a complete testing suite for the MCP Secure Server API, enabling thorough validation and debugging of your implementation.