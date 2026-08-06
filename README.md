# Korea Drug Info MCP Server

A Model Context Protocol (MCP) server for searching Korean drug information using public APIs from the Ministry of Food and Drug Safety (MFDS).

## Features

- **MCP SDK** for building MCP servers with `@modelcontextprotocol/sdk`
- **Hono** web framework for HTTP transport
- **Zod** schema validation
- Ready for Cloudflare Workers with Wrangler
- Vitest for testing

## MCP Tools

### `search_drugs`

Search for drugs by name, manufacturer, or ingredient. Returns a list of drugs with basic information.

**Input Schema:**

- `query` (string): The name of the drug to search for
- `manufacturer` (string, optional): The name of the manufacturer
- `ingredient` (string, optional): The active ingredient
- `source` (enum, default: "all"): The data source to search
    - `"all"`: Tries EasyDrug first, then PermissionInfo
    - `"permission_only"`: Searches only PermissionInfo

**Output:** List of drug summaries with:

- `source`: "EasyDrug" or "PermissionInfo"
- `id`: Item Sequence Number
- `name`: Product Name
- `manufacturer`: Manufacturer Name
- `ingredients`: Active Ingredients (optional)
- `classification`: Professional/General Classification (optional)
- `efficacySummary`: Brief Efficacy (optional)

### `read_drug_detail`

Get detailed information about a specific drug using its ID (Item Sequence Number).

**Input Schema:**

- `id` (string): The unique identifier (Item Sequence Number) of the drug

**Output:** Drug details with:

- `source`: "EasyDrug" or "PermissionInfo"
- `id`: Item Sequence Number
- `name`: Product Name
- `manufacturer`: Manufacturer Name
- `efficacy`: Efficacy/Effect
- `usage`: Usage/Dosage
- `precautions`: Precautions/Warnings
- `interactions`: Drug/Food Interactions
- `sideEffects`: Side Effects
- `storage`: Storage Method
- `image`: Product Image URL
- `permitDate`: Permit Date (optional)
- `cancelDate`: Cancellation/withdrawal date from MFDS (optional)
- `cancelName`: Cancellation/withdrawal type from MFDS (optional)

## Data Sources

This server uses two Korean public APIs:

1. **EasyDrug (e약은요)**: Consumer-friendly drug information with easy-to-understand efficacy, usage, and precautions.
2. **PermissionInfo (DrugPrdtPrmsnInfoService07)**: Official drug permission information with detailed regulatory data.

## Getting Started

```bash
# Install dependencies
pnpm install

# Run the development server
pnpm dev

# Format code
pnpm format

# Lint code
pnpm lint

# Build the project
pnpm build

# Run tests
pnpm test
```

## Configuration

### Environment Variables

Set the `MFDS_SERVICE_KEY` environment variable with your API key from the Korean Public Data Portal:

- Get your API key from: https://data.go.kr
- Service: Drug Information APIs

For local development, create a `.dev.vars` file:

```
MFDS_SERVICE_KEY=your_api_key_here
```

## MCP Endpoint

The MCP server is available at `/mcp`. Use an MCP client (like Claude Desktop or Claude Code) to connect and use the tools.

## Deployment

Deploy to Cloudflare Workers:

```bash
pnpm deploy
```

## License

Apache-2.0, see [LICENSE](LICENSE) for details.
