import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOpenAiIpCheck } from "@/openai-ip";

const BUNDLED_IP = "104.208.184.192";

function stubRanges(...ipv4Prefixes: string[]) {
    const fetchMock = vi.fn<() => Promise<Response>>(async () =>
        Response.json({
            prefixes: ipv4Prefixes.map((ipv4Prefix) => ({ ipv4Prefix })),
        })
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("createOpenAiIpCheck", () => {
    it.each([
        ["198.51.100.15", false],
        ["198.51.100.16", true],
        ["198.51.100.31", true],
        ["198.51.100.32", false],
        ["203.0.113.9", true],
        ["203.0.113.10", false],
    ])("matches range boundaries for %s", async (ip, expected) => {
        stubRanges("198.51.100.16/28", "203.0.113.9/32");
        expect(await createOpenAiIpCheck()(ip)).toBe(expected);
    });

    it.each([undefined, "", "2001:db8::1", "198.51.100", "198.51.100.999"])(
        "does not trust a missing or non-IPv4 address (%j)",
        async (ip) => {
            stubRanges("198.51.100.0/24");
            expect(await createOpenAiIpCheck()(ip)).toBe(false);
        }
    );

    it("fetches the list once a day and then picks up changes", async () => {
        const isOpenAiIp = createOpenAiIpCheck();
        const first = stubRanges("198.51.100.0/24");
        await isOpenAiIp("198.51.100.1");
        await isOpenAiIp("198.51.100.1");
        expect(first).toHaveBeenCalledTimes(1);

        stubRanges("203.0.113.0/24");
        vi.advanceTimersByTime(86_400_000);
        expect(await isOpenAiIp("198.51.100.1")).toBe(false);
        expect(await isOpenAiIp("203.0.113.1")).toBe(true);
    });

    it.each([
        ["an error status", () => new Response("", { status: 503 })],
        ["a non-JSON body", () => new Response("<html>")],
        ["an empty list", () => Response.json({ prefixes: [] })],
        [
            "a trust-everyone range",
            () => Response.json({ prefixes: [{ ipv4Prefix: "0.0.0.0/0" }] }),
        ],
    ])("keeps the bundled list on %s", async (_name, respond) => {
        vi.stubGlobal(
            "fetch",
            vi.fn<() => Promise<Response>>(async () => respond())
        );
        const isOpenAiIp = createOpenAiIpCheck();
        expect(await isOpenAiIp(BUNDLED_IP)).toBe(true);
        expect(await isOpenAiIp("8.8.8.8")).toBe(false);
    });
});
