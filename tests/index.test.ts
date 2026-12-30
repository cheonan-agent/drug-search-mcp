import {
    Client,
    StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import app, { PRIVACY_TEXT, TERMS_TEXT } from "@/index";
import type { Env } from "@/types";
import privacyMd from "~/legal/privacy.md?raw";
import termsMd from "~/legal/terms.md?raw";

type LimiterMock = (options: { key: string }) => Promise<{ success: boolean }>;

function makeEnv(overrides: Partial<Env> = {}): Env {
    return {
        MFDS_SERVICE_KEY: "test-key",
        MCP_RATE_LIMITER: {
            limit: vi.fn<LimiterMock>().mockResolvedValue({ success: true }),
        },
        OPENAI_APPS_CHALLENGE: undefined,
        ...overrides,
    } satisfies Env;
}

const LIST_TOOLS = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/list",
});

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

describe("legal and support pages", () => {
    it("serves the exact final privacy policy from the legal source", async () => {
        const res = await app.request("/privacy", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        const body = await res.text();
        expect(body).toBe(PRIVACY_TEXT);
        expect(body).toBe(privacyMd);
        expect(body).not.toContain("최초 공개일:");
        expect(body).toContain("시행일: 2026년 8월 10일");
        // Meaningful disclosure markers: operator/contact, processors,
        // free best-effort nature, medical caution, non-SLA support.
        for (const marker of [
            "concertypin",
            "concertypin@gmail.com",
            "Cloudflare Free Tier",
            "Google LLC",
            "무료 개인 프로젝트",
            "건강정보",
            "답변이나 해결을 보장하지 않지만",
        ]) {
            expect(body).toContain(marker);
        }
    });

    it("serves the exact final terms from the legal source with the decided dates", async () => {
        const res = await app.request("/terms", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        const body = await res.text();
        expect(body).toBe(TERMS_TEXT);
        expect(body).toBe(termsMd);
        expect(body).toContain("공고일: 2026년 8월 10일");
        expect(body).toContain("시행일: 2026년 9월 10일");
        expect(body).toContain("2026년 9월 9일까지");
        expect(body).toContain("2026년 8월 5일 공개 임시 약관");
        for (const marker of [
            "concertypin",
            "concertypin@gmail.com",
            "Cloudflare Free Tier",
            "best effort",
            "의학적 진단·처방",
            "보증하거나 약속하지 않습니다",
            "책임을 지지 않습니다",
        ]) {
            expect(body).toContain(marker);
        }
    });

    it("serves the exact support page as 200 text/plain without redirecting", async () => {
        const res = await app.request("/support", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        expect(res.headers.get("Location")).toBeNull();
        expect(await res.text()).toBe(`Korea Drug Info Support

Privacy requests and private inquiries:
concertypin@gmail.com

Public bug reports and feature suggestions:
https://github.com/concertypin/drug-search-mcp/issues

Do not post personal information, health information, prescriptions,
diagnoses, symptoms, API keys, or other confidential information to GitHub Issues.

General technical support is best effort. A response, fix, or response time is not guaranteed.
Privacy rights requests are handled according to applicable law.`);
    });

    it("puts every notice and policy link before the absolute MCP URL at the root", async () => {
        const res = await app.request("/", {}, makeEnv());
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
        const body = await res.text();
        const mcpUrl = "https://drug-search-mcp.condev.workers.dev/mcp";
        const mcpIndex = body.indexOf(mcpUrl);
        expect(mcpIndex).toBeGreaterThanOrEqual(0);
        // Every warning/privacy/terms/support marker must exist and come
        // before the MCP URL so users see the conditions first.
        for (const marker of [
            "무료·best-effort 서비스입니다",
            "의료 조언이 아닙니다",
            "개인정보·건강정보를 입력하지 마세요",
            "Privacy: https://drug-search-mcp.condev.workers.dev/privacy",
            "Terms: https://drug-search-mcp.condev.workers.dev/terms",
            "Support: https://drug-search-mcp.condev.workers.dev/support",
        ]) {
            const markerIndex = body.indexOf(marker);
            expect(markerIndex).toBeGreaterThanOrEqual(0);
            expect(markerIndex).toBeLessThan(mcpIndex);
        }
    });
});

describe("rate limiting", () => {
    it("returns 429 with Retry-After when the limiter denies", async () => {
        const serviceKeyMarker = "MFDS_SERVICE_KEY_MARKER_7c21";
        const ephemeralMarker = "EPHEMERAL_USER_MARKER_3a94";
        const ipMarker = "CLIENT_IP_MARKER_6e58";
        const queryMarker = "QUERY_MARKER_d1b7";
        const limit = vi
            .fn<LimiterMock>()
            .mockResolvedValue({ success: false });
        const env = makeEnv({
            MCP_RATE_LIMITER: { limit },
            MFDS_SERVICE_KEY: serviceKeyMarker,
        });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    "OpenAI-Ephemeral-User-Id": ephemeralMarker,
                    "CF-Connecting-IP": ipMarker,
                },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    method: "tools/call",
                    params: {
                        name: "search_drugs",
                        arguments: { query: queryMarker },
                    },
                }),
            },
            env
        );
        expect(res.status).toBe(429);
        expect(res.headers.get("Retry-After")).toBe("60");
        expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
        const body = await res.json();
        expect(body).toEqual({
            jsonrpc: "2.0",
            id: null,
            error: {
                code: -32003,
                message: "Rate limit exceeded",
                data: { retryAfterSeconds: 60 },
            },
        });
        // The denial still keys the rate limit by the ephemeral user id,
        // which takes precedence over the client IP header.
        expect(limit).toHaveBeenCalledWith({ key: `mcp:${ephemeralMarker}` });
        // The serialized 429 must not leak any request secret or fixture value.
        const serialized = JSON.stringify(body);
        for (const marker of [
            serviceKeyMarker,
            ephemeralMarker,
            ipMarker,
            queryMarker,
        ]) {
            expect(serialized).not.toContain(marker);
        }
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
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    "OpenAI-Ephemeral-User-Id": "user-abc123",
                },
                body: LIST_TOOLS,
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
            const res = await app.request(
                "/mcp",
                {
                    method: "POST",
                    headers: {
                        "content-type": "application/json",
                        accept: "application/json, text/event-stream",
                        "OpenAI-Ephemeral-User-Id": ephemeralId,
                        "CF-Connecting-IP": "203.0.113.7",
                    },
                    body: LIST_TOOLS,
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
        const env = makeEnv({ MCP_RATE_LIMITER: { limit } });
        const res = await app.request(
            "/mcp",
            {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    accept: "application/json, text/event-stream",
                    "CF-Connecting-IP": "203.0.113.7",
                },
                body: LIST_TOOLS,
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
            {
                method: "OPTIONS",
                headers: {
                    origin: "https://example.com",
                    "Access-Control-Request-Method": "POST",
                },
            },
            env
        );
        expect(res.status).toBe(204);
        expect(limit).not.toHaveBeenCalled();
    });
});

describe("MCP transport", () => {
    it.each([
        { mode: "legacy", era: /^2025-/ },
        { mode: "auto", era: /^2026-07-28$/ },
    ] as const)("serves the tools to $mode clients", async ({ mode, era }) => {
        const client = new Client(
            { name: "test-client", version: "0.0.0" },
            { versionNegotiation: { mode } }
        );
        await client.connect(
            new StreamableHTTPClientTransport(
                new URL("https://worker.test/mcp"),
                {
                    fetch: async (url, init) =>
                        app.request(url, init, makeEnv()),
                }
            )
        );
        expect(client.getNegotiatedProtocolVersion()).toMatch(era);
        expect(client.getServerCapabilities()?.tools?.listChanged).toBe(false);
        const { tools } = await client.listTools();
        expect(tools.map((tool) => tool.name)).toEqual([
            "search_drugs",
            "read_drug_detail",
        ]);
        await client.close();
    });

    // The server is stateless: 405 tells clients to fall back to plain POST.
    it.each(["GET", "DELETE"])("rejects %s with 405", async (method) => {
        const res = await app.request(
            "https://worker.test/mcp",
            { method, headers: { Accept: "text/event-stream" } },
            makeEnv()
        );
        expect(res.status).toBe(405);
    });
});
