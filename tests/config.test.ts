import { describe, expect, it } from "vitest";

import config from "~/cloudflare.config.ts?raw";
import packageJson from "~/package.json?raw";
// oxlint-disable-next-line import/default -- `?raw` imports are strings.
import cfScript from "~/scripts/cf.ts?raw";

// The privacy policy discloses that persistent application observability and
// CLI usage telemetry are disabled. These tests pin the active values, so a
// commented example can never satisfy the assertions.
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

    it("runs every cf command with telemetry turned off", () => {
        expect(cfScript).toContain('CF_SEND_TELEMETRY: "false"');
        // Scripts must go through scripts/cf.ts, never call cf directly.
        expect(packageJson).not.toMatch(/"cf |&& cf /);
    });
});
