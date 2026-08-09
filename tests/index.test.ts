import { afterEach, describe, expect, it, vi } from "vitest";
import { StreamableHTTPTransport } from "@hono/mcp";
import app, { PRIVACY_TEXT, TERMS_TEXT, type WorkerBindings } from "@/index";

const SUPPORT_URL = "https://github.com/concertypin/drug-search-mcp/issues";

type LimiterMock = (options: { key: string }) => Promise<{ success: boolean }>;

function makeEnv(overrides: Partial<WorkerBindings> = {}): WorkerBindings {
    return {
        MFDS_SERVICE_KEY: "test-key",
        MCP_RATE_LIMITER: {
            limit: vi.fn<LimiterMock>().mockResolvedValue({ success: true }),
        },
        OPENAI_APPS_CHALLENGE: undefined,
        ...overrides,
    } satisfies WorkerBindings;
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("domain verification", () => {
    it("serves the trimmed challenge token with no-store", async () => {
        const env = makeEnv({
            OPENAI_APPS_CHALLENGE: "  challenge-token  ",
        });
        const res = await app.request(
            "/.well-known/openai-apps-challenge",
            {},
            env
        );
        expect(res.status).toBe(200);
        expect(await res.text()).toBe("challenge-token");
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
    });

    it("returns 404 when no challenge token is configured", async () => {
        const res = await app.request(
            "/.well-known/openai-apps-challenge",
            {},
            makeEnv()
        );
        expect(res.status).toBe(404);
        expect(await res.text()).toBe("Challenge token is not configured");
    });
});

describe("provisional listing pages", () => {
    it("serves the exact provisional privacy policy", async () => {
        const res = await app.request("/privacy", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        expect(await res.text()).toBe(PRIVACY_TEXT);
    });

    it("serves the exact provisional terms of service", async () => {
        const res = await app.request("/terms", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        expect(await res.text()).toBe(TERMS_TEXT);
    });

    it("redirects /support to the GitHub issues page", async () => {
        const res = await app.request("/support", {}, makeEnv());
        expect(res.status).toBe(302);
        expect(res.headers.get("Location")).toBe(SUPPORT_URL);
    });

    it("lists the MCP and policy endpoints at the root", async () => {
        const res = await app.request("/", {}, makeEnv());
        expect(res.status).toBe(200);
        const body = await res.text();
        for (const path of ["/mcp", "/privacy", "/terms", "/support"]) {
            expect(body).toContain(path);
        }
    });
});

describe("rate limiting", () => {
    it("returns 429 with Retry-After when the limiter denies", async () => {
        const limit = vi
            .fn<LimiterMock>()
            .mockResolvedValue({ success: false });
        const env = makeEnv({ MCP_RATE_LIMITER: { limit } });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: "{}",
            },
            env
        );
        expect(res.status).toBe(429);
        expect(res.headers.get("Retry-After")).toBe("60");
        expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
        expect(await res.json()).toEqual({
            jsonrpc: "2.0",
            id: null,
            error: {
                code: -32003,
                message: "Rate limit exceeded",
                data: { retryAfterSeconds: 60 },
            },
        });
        expect(limit).toHaveBeenCalledWith({ key: "mcp:anonymous" });
    });

    it("echoes the JSON-RPC request id in the 429 error", async () => {
        const limit = vi
            .fn<LimiterMock>()
            .mockResolvedValue({ success: false });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: 7,
                    method: "tools/call",
                    params: { name: "search_drugs", arguments: { query: "x" } },
                }),
            },
            makeEnv({ MCP_RATE_LIMITER: { limit } })
        );
        expect(res.status).toBe(429);
        const body = await res.json();
        expect(body).toMatchObject({ id: 7, error: { code: -32003 } });
    });

    it("returns a null id for a non-string, non-number JSON-RPC id", async () => {
        const limit = vi
            .fn<LimiterMock>()
            .mockResolvedValue({ success: false });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: true,
                    method: "tools/call",
                    params: { name: "search_drugs", arguments: { query: "x" } },
                }),
            },
            makeEnv({ MCP_RATE_LIMITER: { limit } })
        );
        expect(res.status).toBe(429);
        const body = await res.json();
        expect(body).toMatchObject({ id: null, error: { code: -32003 } });
    });

    it("keys the rate limit by the OpenAI ephemeral user id when present", async () => {
        const limit = vi.fn<LimiterMock>().mockResolvedValue({ success: true });
        vi.spyOn(
            StreamableHTTPTransport.prototype,
            "handleRequest"
        ).mockResolvedValue(new Response("ok", { status: 200 }));
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    "OpenAI-Ephemeral-User-Id": "user-abc123",
                },
                body: "{}",
            },
            makeEnv({ MCP_RATE_LIMITER: { limit } })
        );
        expect(res.status).toBe(200);
        expect(limit).toHaveBeenCalledWith({ key: "mcp:user-abc123" });
    });

    it.each(["", "   "])(
        "falls back to the client IP when the ephemeral user id header is blank (%j)",
        async (ephemeralId) => {
            const limit = vi
                .fn<LimiterMock>()
                .mockResolvedValue({ success: true });
            vi.spyOn(
                StreamableHTTPTransport.prototype,
                "handleRequest"
            ).mockResolvedValue(new Response("ok", { status: 200 }));
            const res = await app.request(
                "/mcp",
                {
                    method: "POST",
                    headers: {
                        "content-type": "application/json",
                        "OpenAI-Ephemeral-User-Id": ephemeralId,
                        "CF-Connecting-IP": "203.0.113.7",
                    },
                    body: "{}",
                },
                makeEnv({ MCP_RATE_LIMITER: { limit } })
            );
            expect(res.status).toBe(200);
            expect(limit).toHaveBeenCalledWith({ key: "mcp:203.0.113.7" });
        }
    );

    it("does not rate limit GET /mcp (405 without consuming the bucket)", async () => {
        const limit = vi
            .fn<LimiterMock>()
            .mockResolvedValue({ success: false });
        const res = await app.request(
            "/mcp",
            { method: "GET", headers: { Accept: "text/event-stream" } },
            makeEnv({ MCP_RATE_LIMITER: { limit } })
        );
        expect(res.status).toBe(405);
        expect(limit).not.toHaveBeenCalled();
    });

    it("keys the rate limit by the client IP when present", async () => {
        const limit = vi.fn<LimiterMock>().mockResolvedValue({ success: true });
        vi.spyOn(
            StreamableHTTPTransport.prototype,
            "handleRequest"
        ).mockResolvedValue(new Response("ok", { status: 200 }));
        const env = makeEnv({ MCP_RATE_LIMITER: { limit } });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    "CF-Connecting-IP": "203.0.113.7",
                },
                body: "{}",
            },
            env
        );
        expect(res.status).toBe(200);
        expect(limit).toHaveBeenCalledWith({ key: "mcp:203.0.113.7" });
    });

    it("does not rate limit CORS preflight", async () => {
        const limit = vi.fn<LimiterMock>();
        const env = makeEnv({ MCP_RATE_LIMITER: { limit } });
        const res = await app.request(
            "/mcp",
            { method: "OPTIONS", headers: { origin: "https://example.com" } },
            env
        );
        expect(res.status).toBe(204);
        expect(limit).not.toHaveBeenCalled();
    });
});

describe("MCP transport", () => {
    it("passes the transport response through byte-for-byte", async () => {
        const sseBody =
            'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"x":"\\uD55C"}}\n\n';
        const handleRequestSpy = vi
            .spyOn(StreamableHTTPTransport.prototype, "handleRequest")
            .mockResolvedValue(
                new Response(sseBody, {
                    status: 200,
                    headers: { "Content-Type": "text/event-stream" },
                })
            );
        try {
            const res = await app.request(
                "/mcp",
                {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: "{}",
                },
                makeEnv()
            );
            expect(res.status).toBe(200);
            expect(res.headers.get("Content-Type")).toBe("text/event-stream");
            expect(await res.text()).toBe(sseBody);
        } finally {
            handleRequestSpy.mockRestore();
        }
    });

    it("rejects GET with 405 so clients fall back to stateless POST", async () => {
        const handleRequestSpy = vi.spyOn(
            StreamableHTTPTransport.prototype,
            "handleRequest"
        );
        const res = await app.request(
            "/mcp",
            { method: "GET", headers: { Accept: "text/event-stream" } },
            makeEnv()
        );
        expect(res.status).toBe(405);
        // The transport must not be invoked for the rejected GET.
        expect(handleRequestSpy).not.toHaveBeenCalled();
        handleRequestSpy.mockRestore();
    });
});
