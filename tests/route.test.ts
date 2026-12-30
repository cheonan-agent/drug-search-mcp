import { describe, expect, it } from "vitest";

import { createMcpServer } from "@/route";

describe("MCP Server", () => {
    it("should create a McpServer instance", () => {
        const bindings = { MFDS_SERVICE_KEY: "test-key" };
        const app = createMcpServer(bindings);
        expect(app).toBeDefined();
    });

    it("should not be connected initially", () => {
        const bindings = { MFDS_SERVICE_KEY: "test-key" };
        const app = createMcpServer(bindings);
        expect(app.isConnected()).toBe(false);
    });
});
