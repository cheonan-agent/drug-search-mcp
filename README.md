# Korea Drug Info MCP Server

A Model Context Protocol (MCP) server for searching Korean drug information using public APIs from the Ministry of Food and Drug Safety (MFDS).

## Features

- **MCP SDK** for building MCP servers with `@modelcontextprotocol/server`
- **Hono** web framework for HTTP transport
- **Zod** schema validation
- Ready for Cloudflare Workers with the cf CLI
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
2. **PermissionInfo (DrugPrdtPrmsnInfoService08)**: Official drug permission information with detailed regulatory data.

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

### 사용 전 안내

Korea Drug Info는 무료·best-effort 서비스입니다. 가동, 정확성, 응답속도,
지속적인 제공 또는 기술지원을 보장하지 않으며, 무료 할당량 소진이나 운영자의
판단에 따라 제한·중단·종료될 수 있습니다.

서비스 결과는 의료 조언이 아닙니다. 진단·처방·복약 결정에 사용하지 말고,
개인정보·건강정보를 입력하지 마세요.

아래 MCP URL을 등록하거나 호출하기 전에
[이용약관](https://drug-search-mcp.condev.workers.dev/terms)과
[개인정보 처리방침](https://drug-search-mcp.condev.workers.dev/privacy)을
확인하세요. 이 고지를 확인할 합리적인 기회가 제공된 후 MCP 도구를 호출하면
해당 요청에는 위 이용약관이 적용됩니다.

MCP URL: `https://drug-search-mcp.condev.workers.dev/mcp`

## Deployment

Deploy to Cloudflare Workers:

```bash
pnpm run deploy
```

## License

Apache-2.0, see [LICENSE](LICENSE) for details.
