import * as z from "zod";
import bundledRanges from "./openai-connector-ips.json";

/** Egress ranges OpenAI publishes for ChatGPT connector (MCP) traffic. */
export const OPENAI_RANGES_URL = "https://openai.com/chatgpt-connectors.json";

const REFRESH_INTERVAL_MS = 86_400_000; // 24 hours
const RETRY_INTERVAL_MS = 300_000; // 5 minutes after a failed refresh
const FETCH_TIMEOUT_MS = 2_000;

const RangesSchema = z.object({
    prefixes: z
        .array(z.object({ ipv4Prefix: z.string().optional() }))
        .nonempty(),
});

interface Ipv4Range {
    first: number;
    last: number;
}

function parseIpv4(address: string): number | undefined {
    const octets = address.split(".");
    if (octets.length !== 4) return undefined;
    let value = 0;
    for (const octet of octets) {
        if (!/^\d{1,3}$/.test(octet) || Number(octet) > 255) return undefined;
        value = value * 256 + Number(octet);
    }
    return value;
}

function parseRange(cidr: string): Ipv4Range | undefined {
    const [address = "", bits = "", ...rest] = cidr.split("/");
    const base = parseIpv4(address);
    // A /0 would trust every client, so it is rejected as malformed.
    if (base === undefined || rest.length > 0 || !/^\d{1,2}$/.test(bits)) {
        return undefined;
    }
    const prefixLength = Number(bits);
    if (prefixLength < 1 || prefixLength > 32) return undefined;
    const size = 2 ** (32 - prefixLength);
    const first = Math.floor(base / size) * size;
    return { first, last: first + size - 1 };
}

/** Throws unless the document yields at least one usable IPv4 range. */
function parseRanges(document: unknown): Ipv4Range[] {
    const ranges = RangesSchema.parse(document)
        .prefixes.map(({ ipv4Prefix }) =>
            ipv4Prefix === undefined ? undefined : parseRange(ipv4Prefix)
        )
        .filter((range) => range !== undefined);
    if (ranges.length === 0) throw new Error("No usable OpenAI ranges");
    return ranges;
}

/**
 * Creates a check for whether a client IP belongs to OpenAI. The published
 * list is refreshed daily per isolate; when it cannot be fetched, the last
 * good list (initially the copy bundled with the Worker) stays in use.
 */
export function createOpenAiIpCheck(): (
    clientIp: string | undefined
) => Promise<boolean> {
    let ranges = parseRanges(bundledRanges);
    let refreshAt = 0;

    return async (clientIp) => {
        const ip = clientIp === undefined ? undefined : parseIpv4(clientIp);
        if (ip === undefined) return false;

        if (Date.now() >= refreshAt) {
            // Set first so concurrent requests do not all refetch the list.
            refreshAt = Date.now() + RETRY_INTERVAL_MS;
            try {
                const response = await fetch(OPENAI_RANGES_URL, {
                    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
                });
                if (!response.ok) throw new Error("Unexpected status");
                ranges = parseRanges(await response.json());
                refreshAt = Date.now() + REFRESH_INTERVAL_MS;
            } catch {
                console.error("OPENAI_IP_RANGES_REFRESH_FAILED");
            }
        }
        return ranges.some(({ first, last }) => ip >= first && ip <= last);
    };
}
