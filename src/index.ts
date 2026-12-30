import { createMcpServer, type McpBindings } from "./route";
import { createOpenAiIpCheck } from "./openai-ip";
import { StreamableHTTPTransport } from "@hono/mcp";
import { Hono } from "hono";
import privacyText from "../legal/privacy.md?raw";
import termsText from "../legal/terms.md?raw";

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

export const PRIVACY_TEXT = privacyText;

export const TERMS_TEXT = termsText;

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

const isOpenAiIp = createOpenAiIpCheck();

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
        // stateless noise, so counting them would waste the bucket. The MFDS
        // upstream quota (~10k/day) is guarded primarily by the response
        // cache.
        if (c.req.method !== "POST") {
            return next();
        }
        // ChatGPT users share OpenAI's egress IPs, so they are told apart by
        // the opaque OpenAI-Ephemeral-User-Id header. Anyone can send that
        // header, so it only counts when the request comes from an OpenAI IP;
        // otherwise a client could dodge the limit by changing it every time.
        // A blank header falls back to the IP too, instead of charging every
        // such request to the shared "anonymous" bucket.
        const clientIp = c.req.header("CF-Connecting-IP")?.trim();
        const ephemeralUserId = c.req
            .header("OpenAI-Ephemeral-User-Id")
            ?.trim();
        const userKey =
            ephemeralUserId && (await isOpenAiIp(clientIp))
                ? ephemeralUserId
                : clientIp || "anonymous";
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
    .get("/support", (c) =>
        c.text(`Korea Drug Info Support

Privacy requests and private inquiries:
concertypin@gmail.com

Public bug reports and feature suggestions:
https://github.com/concertypin/drug-search-mcp/issues

Do not post personal information, health information, prescriptions,
diagnoses, symptoms, API keys, or other confidential information to GitHub Issues.

General technical support is best effort. A response, fix, or response time is not guaranteed.
Privacy rights requests are handled according to applicable law.`)
    )
    .get("/", (c) =>
        c.text(`Korea Drug Info

Korea Drug Info는 무료·best-effort 서비스입니다. 가동, 정확성, 응답속도,
지속적인 제공 또는 기술지원을 보장하지 않으며, 무료 할당량 소진이나 운영자의
판단에 따라 제한·중단·종료될 수 있습니다.

서비스 결과는 의료 조언이 아닙니다. 진단·처방·복약 결정에 사용하지 말고,
개인정보·건강정보를 입력하지 마세요.

Privacy: https://drug-search-mcp.condev.workers.dev/privacy
Terms: https://drug-search-mcp.condev.workers.dev/terms
Support: https://drug-search-mcp.condev.workers.dev/support

MCP URL: https://drug-search-mcp.condev.workers.dev/mcp`)
    );

export default app;
