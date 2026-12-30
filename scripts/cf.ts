/**
 * @fileoverview
 * Runs the cf CLI with usage telemetry turned off, as the privacy policy states.
 * cf has no config option for this, only an environment variable.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(
    new URL("bin/cf", import.meta.resolve("cf/package.json"))
);
const { error, status } = spawnSync(
    process.execPath,
    [cli, ...process.argv.slice(2)],
    {
        env: { ...process.env, CF_SEND_TELEMETRY: "false" },
        stdio: "inherit",
    }
);
if (error) throw error;
process.exit(status ?? 1);
