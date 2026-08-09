import { createMcpServer, type McpBindings } from "./route";
import { StreamableHTTPTransport } from "@hono/mcp";
import { Hono } from "hono";

/**
 * @fileoverview
 * This is the main entry point of the Hono application. It sets up the routing
 * and middleware for the application.
 * Don't make this file too large. If you need to add more routes, create
 * separate route files and import them here.
 */

export interface WorkerBindings extends McpBindings {
    MCP_RATE_LIMITER: RateLimit;
    OPENAI_APPS_CHALLENGE?: string;
}

export const PRIVACY_TEXT = `Korea Drug Info MCP Server
Privacy Policy (Provisional Placeholder)
Effective date: 2026-08-05

This temporary notice exists to describe the current technical data flow and will be replaced after legal review before public submission.

- This service does not provide user accounts.
- Drug search terms, manufacturer names, ingredients, and drug IDs are sent to the Korean Ministry of Food and Drug Safety (MFDS) only to answer the request.
- Request inputs are not retained after processing. Worker observability and Wrangler metrics are disabled.
- Cloudflare may transiently process network metadata to deliver requests, provide security, and enforce rate limits.
- Successful public MFDS responses may be cached at the edge under a SHA-256 key that contains neither the request text nor the MFDS service key. Search responses expire after 24 hours; detail responses expire after 48 hours.
- This service does not sell user data.

Support: https://github.com/concertypin/drug-search-mcp/issues
Do not include personal or health information in a public support issue.
`;

export const TERMS_TEXT = `Korea Drug Info MCP Server
Terms of Service (Provisional Placeholder)
Effective date: 2026-08-05

These temporary terms exist for integration testing and will be replaced after legal review before public submission.

- Results are for general informational purposes and are not medical advice.
- Verify important information with a clinician, pharmacist, and the official MFDS source.
- Data may be incomplete, delayed, inaccurate, or temporarily unavailable.
- The service is provided without warranties.
- Do not abuse the service or attempt to bypass its limits.

Support: https://github.com/concertypin/drug-search-mcp/issues
`;

const SUPPORT_URL = "https://github.com/concertypin/drug-search-mcp/issues";

/**
 * Extracts the JSON-RPC request id so an over-limit reply is a well-formed
 * JSON-RPC error the MCP client can surface, instead of an opaque 429 body.
 * Batch arrays, malformed bodies, and ids that are not a string or number
 * (JSON-RPC 2.0 allows only String, Number, or NULL) fall back to null so
 * the echoed response stays protocol-valid.
 */
function jsonRpcRequestId(bodyText: string): unknown {
    try {
        const parsed: unknown = JSON.parse(bodyText);
        if (
            typeof parsed === "object" &&
            parsed !== null &&
            !Array.isArray(parsed) &&
            "id" in parsed
        ) {
            const id: unknown = parsed.id;
            if (typeof id === "string" || typeof id === "number") {
                return id;
            }
        }
    } catch {
        // Not JSON; the error id defaults to null.
    }
    return null;
}

const app = new Hono<{ Bindings: WorkerBindings }>()
    .use("*", async (c, next) => {
        // CORS allow all
        const requestedOrigin = c.req.header("Origin");
        if (requestedOrigin) {
            c.header("Access-Control-Allow-Origin", requestedOrigin);
        }
        c.header(
            "Access-Control-Allow-Methods",
            "GET, POST, PUT, DELETE, PATCH"
        );
        const requestedHeaders = c.req.header("Access-Control-Request-Headers");
        if (requestedHeaders) {
            c.header("Access-Control-Allow-Headers", requestedHeaders);
            c.header("Access-Control-Expose-Headers", requestedHeaders);
        }
        if (c.req.method === "OPTIONS") {
            c.status(204);
            return c.newResponse(null);
        }
        return next();
    })
    .use("/mcp", async (c, next) => {
        // Rate limit MCP JSON-RPC POSTs. Only POST is charged: the GET stream
        // is rejected with 405 before the transport and DELETE/OPTIONS are
        // stateless noise, so counting them would waste the bucket. Requests
        // from ChatGPT/Codex carry the opaque OpenAI-Ephemeral-User-Id when
        // present and non-empty; fall back to the client IP otherwise. The
        // MFDS upstream quota (~10k/day) is guarded primarily by the response
        // cache.
        if (c.req.method !== "POST") {
            return next();
        }
        // A blank ephemeral-user header (empty or whitespace-only) must not
        // defeat the IP fallback: it would otherwise charge every such
        // request to the shared "anonymous" bucket.
        const userKey =
            c.req.header("OpenAI-Ephemeral-User-Id")?.trim() ||
            c.req.header("CF-Connecting-IP")?.trim() ||
            "anonymous";
        const outcome = await c.env.MCP_RATE_LIMITER.limit({
            key: "mcp:" + userKey,
        });
        if (!outcome.success) {
            c.header("Retry-After", "60");
            return c.json(
                {
                    jsonrpc: "2.0",
                    id: jsonRpcRequestId(await c.req.text()),
                    error: {
                        code: -32003, // MCP "Resource exhausted"
                        message: "Rate limit exceeded",
                        data: { retryAfterSeconds: 60 },
                    },
                },
                429
            );
        }
        return next();
    })
    .get("/mcp", (c) => {
        // The server is stateless: requests are handled per-request, so no
        // persistent SSE stream is provided. Clients (per the MCP Streamable
        // HTTP spec) treat a 405 on GET as "SSE stream not supported" and fall
        // back to stateless POST, which is the path this deployment supports.
        return c.body(null, 405);
    })
    .all("/mcp", async (c) => {
        const mcpServer = createMcpServer(c.env, {
            cache: caches.default,
            cacheOrigin: new URL(c.req.url).origin,
            waitUntil: (promise) => c.executionCtx.waitUntil(promise),
        });
        const transport = new StreamableHTTPTransport();
        await mcpServer.connect(transport);
        // Pass the transport response through untouched: JSON/SSE body bytes,
        // streaming, status, and headers must not be regenerated.
        return await transport.handleRequest(c);
    })
    .get("/.well-known/openai-apps-challenge", (c) => {
        const token = c.env.OPENAI_APPS_CHALLENGE?.trim();
        if (!token) {
            return c.text("Challenge token is not configured", 404);
        }
        c.header("Cache-Control", "no-store");
        return c.text(token);
    })
    .get("/privacy", (c) => c.text(PRIVACY_TEXT))
    .get("/terms", (c) => c.text(TERMS_TEXT))
    .get("/support", (c) => c.redirect(SUPPORT_URL, 302))
    .get("/", (c) =>
        c.text(
            "Korea Drug Info MCP Server.\n" +
                "Available endpoints:\n" +
                "- /mcp: MCP endpoint (Streamable HTTP)\n" +
                "- /privacy: Privacy Policy\n" +
                "- /terms: Terms of Service\n" +
                "- /support: Support"
        )
    );

export default app;
