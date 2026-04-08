import { createMcpServer } from "./route";
import { StreamableHTTPTransport } from "@hono/mcp";
import { Hono } from "hono";
import type { McpBindings } from "./route";

/**
 * @fileoverview
 * This is the main entry point of the Hono application. It sets up the routing
 * and middleware for the application.
 * Don't make this file too large. If you need to add more routes, create
 * separate route files and import them here.
 */

const app = new Hono<{ Bindings: McpBindings }>()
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
    .all("/mcp", async (c) => {
        const mcpServer = createMcpServer(c.env);
        const transport = new StreamableHTTPTransport();
        await mcpServer.connect(transport);
        const response = await transport.handleRequest(c);
        if (!response) {
            return;
        }
        // 응답 body의 유니코드 이스케이프만 디코딩
        const text = await response.text();
        const decoded = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, code) =>
            String.fromCharCode(parseInt(code, 16))
        );
        return new Response(decoded, {
            status: response.status,
            headers: response.headers,
        });
    })
    .get("/", (c) => {
        return c.text(
            "Korea Drug Info MCP Server. Use /mcp endpoint for MCP connections."
        );
    });

export default app;
