# AGENTS.md

This file provides guidance to AI agents when working with code in this repository.
All agents, such as Claude Code, should keep `**/AGENTS.md` in mind.

## Coding Standards

If you can't access the project's convention, such as hono, typescript, typescript-schema, ask user for adding MCP server.

MCP Server:

- Endpoint: https://conventions.aieuroka.workers.dev/mcp (for most clients), https://conventions.aieuroka.workers.dev/with-tool/mcp (for GitHub Copilot, which doesn't support resource retrieval)
- Streamable HTTP, without authentication

## Project Type

This is **Korea Drug Info**, an MCP server for Korean drug data from the MFDS public APIs. It is based on [template-mcp-ts](https://github.com/templecon/template-mcp-ts) and uses:

- MCP SDK for the tools
- Hono web framework for HTTP transport
- Zod validation for MCP tool schemas
- Vitest with Cloudflare worker pool for testing

## Development Commands

```bash
# Start development server (Vite with the Cloudflare plugin)
pnpm dev

# Build for production (Cloudflare Workers)
pnpm build

# Format code
pnpm format

# Lint code
pnpm lint

# Run tests
pnpm test
```

## TypeScript Configuration

- Path alias: `@/*` maps to `src/*` (configured in `tsconfig.base.json`)

## Package Manager

This project uses pnpm.

## Cloudflare Workers

This project uses the `cf` CLI and the Cloudflare Vite plugin for Workers development and deployment.
Configuration is in `cloudflare.config.ts`. Binding and runtime types are generated into `.cloudflare/types`.

Run cf through `scripts/cf.ts`, which turns off usage telemetry. `legal/privacy.md` promises this, and also that observability stays disabled in `cloudflare.config.ts`.
