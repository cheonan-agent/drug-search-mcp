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
Privacy Policy
Effective date: 2026-08-06
Last updated: 2026-08-06

This policy explains how this service handles information when you use its MCP
tools or public HTTP endpoints.

1. Information handled

- The service receives the drug search terms and filters you explicitly send:
  drug name, manufacturer, active ingredient, source, and drug ID.
- The service may receive network metadata such as an IP address from the
  hosting platform. It uses that metadata only as a fallback rate-limit key.
- When supplied by an MCP host, the service may receive an opaque
  OpenAI-Ephemeral-User-Id value. It is used only as a rate-limit key and is
  not used to identify you, authenticate you, build a profile, or send
  advertising.
- The service does not require an account and does not request passwords,
  payment information, precise location, government identifiers, or health
  records. Do not include personal or patient information in a drug query.
- The service does not intentionally collect cookies, analytics identifiers,
  conversation history, or telemetry.

2. Purposes and recipients

- We process the explicit request to search or retrieve drug information.
- The request parameters needed for a lookup are sent to the Korean Ministry
  of Food and Drug Safety (MFDS) public APIs through the Korean Public Data
  Portal. The MFDS service key is held by the server and is never returned
  to clients.
- Cloudflare provides the Worker hosting, network delivery, rate limiting,
  and edge cache. Cloudflare may process network metadata under its own
  policies and security obligations.
- We do not sell personal information and do not use requests for behavioral
  advertising or profiling.

3. Retention and caching

- The application does not maintain user accounts or an application database.
- Successful public MFDS responses may be cached at the Cloudflare edge under
  a SHA-256 key that contains neither the request text nor the service key.
  Search responses expire after 24 hours and detail responses expire after
  48 hours.
- The cache contains public MFDS response data, not an account-linked user
  profile. Rate-limit counters are maintained by Cloudflare for the configured
  rate-limit window.
- Worker observability and Wrangler metrics are disabled for this service.
  We do not intentionally retain application access logs or request profiles.

4. Your choices and controls

- You can stop using the service at any time; no account deletion is needed.
- You may contact us at the support address below with privacy questions or
  a request concerning information you believe is associated with you.
  Because the service does not maintain user accounts and its cache contains
  public responses rather than user profiles, we may be unable to identify
  or delete data that is not attributable to a specific person.
- Do not post personal, patient, or other sensitive information in public
  support issues.

5. Children and changes

This service is not directed at children under 13. We may update this policy
when the service or its data practices change. The effective date above will
be updated with material changes.

Support: https://github.com/concertypin/drug-search-mcp/issues
`;

export const TERMS_TEXT = `Korea Drug Info MCP Server
Terms of Service
Effective date: 2026-08-06
Last updated: 2026-08-06

1. Service

This service provides search and lookup access to public Korean drug
information supplied by the Korean Ministry of Food and Drug Safety (MFDS).
The service normalizes public API responses and converts regulatory document
content into readable text and Markdown.

2. Important health-information notice

Results are for general information only and are not medical advice,
diagnosis, treatment, or a prescription. Do not start, stop, combine, or
change a medicine based only on this service. Consult a qualified doctor or
pharmacist, and confirm important information with the official MFDS source
and the product packaging or prescribing information.

3. Accuracy and availability

MFDS data may be incomplete, delayed, changed, withdrawn, or temporarily
unavailable. We do not guarantee that a result is current, complete, suitable
for a particular person, or free from errors. The service is not a pharmacy,
prescriber, medical provider, or drug seller.

4. Acceptable use

Use the service lawfully and do not submit personal, patient, payment,
credential, or other sensitive information. Do not abuse the service,
attempt to bypass rate limits or access controls, or use it to make an
automated medical decision without qualified human review.

5. Changes and support

We may change or discontinue the service, its data sources, or these terms.
Questions and reports can be sent to:
https://github.com/concertypin/drug-search-mcp/issues
`;

const SUPPORT_URL = "https://github.com/concertypin/drug-search-mcp/issues";

/**
 * Extracts the JSON-RPC request id so an over-limit reply is a well-formed
 * JSON-RPC error the MCP client can surface, instead of an opaque 429 body.
 * Batch arrays and malformed bodies fall back to a null id.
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
            return parsed.id;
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
        // available; fall back to the client IP otherwise. The MFDS upstream
        // quota (~10k/day) is guarded primarily by the response cache.
        if (c.req.method !== "POST") {
            return next();
        }
        const userKey =
            c.req.header("OpenAI-Ephemeral-User-Id") ??
            c.req.header("CF-Connecting-IP") ??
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
