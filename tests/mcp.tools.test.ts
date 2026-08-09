import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer } from "@/route";
import {
    DISCLAIMER,
    readDrugDetailOutputSchema,
    searchDrugsOutputSchema,
} from "@/schema";
import {
    EASY_DRUG_ITEM,
    EASY_DRUG_LIST_PATH,
    PERMISSION_DETAIL_ITEM,
    PERMISSION_LIST_ITEM,
    SERVICE_KEY,
    envelope,
    jsonResponse,
    stubMfdsFetch,
} from "./fixtures/mfds";

const SEARCH_OUTAGE =
    "Drug search is temporarily unavailable because the MFDS data source failed.";
const DETAIL_OUTAGE =
    "Drug detail lookup is temporarily unavailable because the MFDS data source failed.";

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function contentText(result: unknown): string {
    assert(isRecord(result), "expected a tool result object");
    assert(Array.isArray(result.content), "expected content array");
    const first = result.content[0];
    assert(
        isRecord(first) && typeof first.text === "string",
        "expected text content"
    );
    return first.text;
}

function assertTextMirror(result: unknown): void {
    assert(isRecord(result), "expected a tool result object");
    assert("structuredContent" in result, "expected structured content");
    expect(JSON.parse(contentText(result))).toEqual(result.structuredContent);
}

async function callTool(name: string, args: Record<string, unknown>) {
    const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const server = createMcpServer({ MFDS_SERVICE_KEY: SERVICE_KEY });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.callTool({ name, arguments: args });
    } finally {
        await client.close();
        await server.close();
    }
}

describe("search_drugs", () => {
    it("returns EasyDrug results with structured content and a text mirror", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results).toHaveLength(1);
        expect(output.results[0]).toMatchObject({
            source: "EasyDrug",
            id: EASY_DRUG_ITEM.itemSeq,
            name: EASY_DRUG_ITEM.itemName,
            manufacturer: EASY_DRUG_ITEM.entpName,
        });
        expect(output.disclaimer).toBe(DISCLAIMER);
        assertTextMirror(result);
    });

    it("falls back to PermissionInfo when EasyDrug is empty", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionList: () =>
                jsonResponse(envelope("00", [PERMISSION_LIST_ITEM])),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results[0]).toMatchObject({
            source: "PermissionInfo",
            id: PERMISSION_LIST_ITEM.ITEM_SEQ,
            name: PERMISSION_LIST_ITEM.ITEM_NAME,
        });
        assertTextMirror(result);
    });

    it("skips EasyDrug when an ingredient is specified", async () => {
        const fetchMock = stubMfdsFetch({
            permissionList: () =>
                jsonResponse(envelope("00", [PERMISSION_LIST_ITEM])),
        });
        const result = await callTool("search_drugs", {
            query: "콘서타",
            ingredient: "메틸페니데이트",
        });
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results[0]).toMatchObject({ source: "PermissionInfo" });
        const urls = fetchMock.mock.calls.map(([input]) => String(input));
        expect(urls.some((url) => url.includes(EASY_DRUG_LIST_PATH))).toBe(
            false
        );
    });

    it("skips EasyDrug when source is permission_only", async () => {
        const fetchMock = stubMfdsFetch({
            permissionList: () =>
                jsonResponse(envelope("00", [PERMISSION_LIST_ITEM])),
        });
        const result = await callTool("search_drugs", {
            query: "콘서타",
            source: "permission_only",
        });
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results[0]).toMatchObject({ source: "PermissionInfo" });
        const urls = fetchMock.mock.calls.map(([input]) => String(input));
        expect(urls.some((url) => url.includes(EASY_DRUG_LIST_PATH))).toBe(
            false
        );
    });

    it("returns a successful empty result when the authoritative source is empty", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionList: () => jsonResponse(envelope("00", [])),
        });
        const result = await callTool("search_drugs", { query: "없는약" });
        expect(result.isError).toBe(false);
        expect(result.structuredContent).toEqual({
            results: [],
            disclaimer: DISCLAIMER,
        });
        assertTextMirror(result);
    });

    it("uses PermissionInfo when EasyDrug fails", async () => {
        stubMfdsFetch({
            easyDrugList: () => new Response("boom", { status: 500 }),
            permissionList: () =>
                jsonResponse(envelope("00", [PERMISSION_LIST_ITEM])),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results[0]).toMatchObject({ source: "PermissionInfo" });
        assertTextMirror(result);
    });

    it("returns an outage error when the authoritative PermissionInfo call fails", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionList: () => new Response("boom", { status: 500 }),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe(SEARCH_OUTAGE);
    });

    it("returns an outage error when both sources fail", async () => {
        stubMfdsFetch({
            easyDrugList: () => new Response("boom", { status: 500 }),
            permissionList: () => new Response("boom", { status: 500 }),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe(SEARCH_OUTAGE);
    });

    it("treats a non-success MFDS result code as a failure", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionList: () => jsonResponse(envelope("ERROR-99", null)),
        });
        const result = await callTool("search_drugs", { query: "콘서타" });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe(SEARCH_OUTAGE);
    });

    it("rejects invalid input arguments", async () => {
        const result = await callTool("search_drugs", { query: 123 });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toMatch(/Invalid arguments/);
    });
});

describe("read_drug_detail", () => {
    it("returns EasyDrug detail with structured content and a text mirror", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const result = await callTool("read_drug_detail", {
            id: EASY_DRUG_ITEM.itemSeq,
        });
        expect(result.isError).toBe(false);
        const output = readDrugDetailOutputSchema.parse(
            result.structuredContent
        );
        expect(output.detail).toMatchObject({
            source: "EasyDrug",
            id: EASY_DRUG_ITEM.itemSeq,
            name: EASY_DRUG_ITEM.itemName,
            manufacturer: EASY_DRUG_ITEM.entpName,
        });
        expect(output.disclaimer).toBe(DISCLAIMER);
        assertTextMirror(result);
    });

    it("falls back to PermissionInfo detail when EasyDrug is empty", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionDetail: () =>
                jsonResponse(envelope("00", [PERMISSION_DETAIL_ITEM])),
        });
        const result = await callTool("read_drug_detail", {
            id: PERMISSION_DETAIL_ITEM.ITEM_SEQ,
        });
        expect(result.isError).toBe(false);
        const output = readDrugDetailOutputSchema.parse(
            result.structuredContent
        );
        expect(output.detail).toMatchObject({
            source: "PermissionInfo",
            id: PERMISSION_DETAIL_ITEM.ITEM_SEQ,
            name: PERMISSION_DETAIL_ITEM.ITEM_NAME,
        });
        assertTextMirror(result);
    });

    it("returns not found when the authoritative detail lookup is empty", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionDetail: () => jsonResponse(envelope("00", [])),
        });
        const result = await callTool("read_drug_detail", {
            id: "999999999",
        });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe("Drug details not found");
    });

    it("returns not found when EasyDrug fails but PermissionInfo completes with no item", async () => {
        stubMfdsFetch({
            easyDrugList: () => new Response("boom", { status: 500 }),
            permissionDetail: () => jsonResponse(envelope("00", [])),
        });
        const result = await callTool("read_drug_detail", {
            id: "999999999",
        });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe("Drug details not found");
    });

    it("returns an outage error when the PermissionInfo detail call fails", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionDetail: () => new Response("boom", { status: 500 }),
        });
        const result = await callTool("read_drug_detail", {
            id: EASY_DRUG_ITEM.itemSeq,
        });
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe(DETAIL_OUTAGE);
    });

    it("rejects invalid input arguments", async () => {
        const result = await callTool("read_drug_detail", {});
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toMatch(/Invalid arguments/);
    });
});
