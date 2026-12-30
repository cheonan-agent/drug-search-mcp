import { describe, expect, it } from "vitest";

import config from "~/cloudflare.config.ts?raw";

// The privacy policy discloses that persistent application observability is
// disabled. This test pins the active value, so a commented example can never
// satisfy the assertion.
const activeConfig = config.replaceAll(/^\s*\/\/.*$/gm, "");

describe("privacy policy disclosures", () => {
    it("disables observability exactly once", () => {
        const matches = [
            ...activeConfig.matchAll(
                /observability:\s*\{\s*enabled:\s*(true|false),?\s*\}/g
            ),
        ];
        expect(matches.map((match) => match[1])).toEqual(["false"]);
    });
});
