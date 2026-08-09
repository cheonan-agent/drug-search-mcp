import { describe, expect, it } from "vitest";
import wranglerConfig from "../wrangler.jsonc?raw";

// The privacy policy discloses that persistent application observability and
// Wrangler usage telemetry are disabled. These tests pin the exact active
// config values while tolerating whitespace and commented-out lines, so a
// commented example can never satisfy the assertions.
const activeConfig = wranglerConfig
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

describe("wrangler.jsonc observability disclosure", () => {
    it("sets send_metrics to false exactly once", () => {
        const matches = [
            ...activeConfig.matchAll(
                /^\s*"send_metrics"\s*:\s*(true|false)\s*,?\s*(?:\/\/.*)?$/gm
            ),
        ];
        expect(matches.map((match) => match[1])).toEqual(["false"]);
    });

    it("disables observability exactly once", () => {
        const matches = [
            ...activeConfig.matchAll(
                /"observability"\s*:\s*\{[^{}]*"enabled"\s*:\s*(true|false)[^{}]*\}/g
            ),
        ];
        expect(matches.map((match) => match[1])).toEqual(["false"]);
    });
});
