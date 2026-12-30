import { bindings, defineConfig } from "cf/config";

export default defineConfig({
    worker: {
        name: "drug-search-mcp",
        compatibilityDate: "2026-03-17",
        entrypoint: "./src/index.ts",
        // The privacy policy states that persistent logs are disabled.
        observability: {
            enabled: false,
        },
        env: {
            MFDS_SERVICE_KEY: bindings.secret(),
            MCP_RATE_LIMITER: bindings.rateLimit({
                namespace: "2026080501",
                simple: { limit: 60, period: 60 },
            }),
        },
    },
});
