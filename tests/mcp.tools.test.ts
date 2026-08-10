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
const SEARCH_DRUGS_DESCRIPTION =
    "Search public Korean drug information from MFDS by drug name, manufacturer, or ingredient. General reference only; not medical advice. Do not include personal or health information. Free best-effort service; availability and accuracy are not guaranteed. Terms: https://drug-search-mcp.condev.workers.dev/terms Privacy: https://drug-search-mcp.condev.workers.dev/privacy";
const READ_DETAIL_DESCRIPTION =
    "Read public MFDS drug details by item sequence number. General reference only; not medical advice. Verify important information with MFDS and a qualified doctor or pharmacist. Do not include personal or health information. Free best-effort service. Terms: https://drug-search-mcp.condev.workers.dev/terms Privacy: https://drug-search-mcp.condev.workers.dev/privacy";
const READ_DETAIL_ID_DESCRIPTION =
    "MFDS item sequence number (ITEM_SEQ) or product standard code (PRDLST_STDR_CODE)";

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

async function callTool(
    name: string,
    args: Record<string, unknown>,
    serviceKey: string = SERVICE_KEY
) {
    const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const server = createMcpServer({ MFDS_SERVICE_KEY: serviceKey });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.callTool({ name, arguments: args });
    } finally {
        await client.close();
        await server.close();
    }
}
async function listTools() {
    const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const server = createMcpServer({ MFDS_SERVICE_KEY: SERVICE_KEY });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
        return await client.listTools();
    } finally {
        await client.close();
        await server.close();
    }
}

function serializedArgument(value: unknown): string {
    if (typeof value === "string") return value;
    if (value instanceof Error) {
        return `${value.name}: ${value.message}\n${value.stack ?? ""}`;
    }
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
}

function expectNoMarkers(value: unknown, markers: string[]): void {
    const serialized = serializedArgument(value);
    for (const marker of markers) {
        expect(serialized).not.toContain(marker);
    }
}

function assertToolAnnotations(tool: unknown): void {
    assert(isRecord(tool), "expected tool");
    assert(isRecord(tool.annotations), "expected tool annotations");
    expect(tool.annotations.readOnlyHint).toBe(true);
    expect(tool.annotations.destructiveHint).toBe(false);
    expect(tool.annotations.idempotentHint).toBe(true);
    expect(tool.annotations.openWorldHint).toBe(false);
}

function propertyDescription(schema: unknown, property: string): unknown {
    assert(isRecord(schema), "expected input schema");
    assert(isRecord(schema.properties), "expected schema properties");
    assert(isRecord(schema.properties[property]), "expected property schema");
    return schema.properties[property].description;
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

describe("tool metadata", () => {
    it("exposes the approved descriptions, input schema, and annotations via listTools", async () => {
        const { tools } = await listTools();
        const searchTool = tools.find((tool) => tool.name === "search_drugs");
        const detailTool = tools.find(
            (tool) => tool.name === "read_drug_detail"
        );
        assert(searchTool, "search_drugs missing from tool list");
        assert(detailTool, "read_drug_detail missing from tool list");
        expect(searchTool.description).toBe(SEARCH_DRUGS_DESCRIPTION);
        expect(detailTool.description).toBe(READ_DETAIL_DESCRIPTION);
        expect(propertyDescription(detailTool.inputSchema, "id")).toBe(
            READ_DETAIL_ID_DESCRIPTION
        );
        assertToolAnnotations(searchTool);
        assertToolAnnotations(detailTool);
    });
});

describe("log secrecy", () => {
    it("never leaks query, credential, or upstream markers into results or logs on success", async () => {
        const queryMarker = "MARKER-QUERY-7f3a";
        const resultMsgMarker = "MARKER-RESULTMSG-9b21";
        const serviceKeyMarker = "MARKER-SERVICEKEY-c4d8";
        const errorSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        stubMfdsFetch({
            easyDrugList: () => {
                const successEnvelope = envelope("00", [EASY_DRUG_ITEM]);
                successEnvelope.header.resultMsg = resultMsgMarker;
                return jsonResponse(successEnvelope);
            },
        });
        const result = await callTool(
            "search_drugs",
            { query: queryMarker },
            serviceKeyMarker
        );
        expect(result.isError).toBe(false);
        const output = searchDrugsOutputSchema.parse(result.structuredContent);
        expect(output.results).toHaveLength(1);
        expect(output.disclaimer).toBe(DISCLAIMER);
        assertTextMirror(result);
        expectNoMarkers(result, [
            queryMarker,
            resultMsgMarker,
            serviceKeyMarker,
        ]);
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it("never leaks query, credential, or upstream markers into results or logs on failure", async () => {
        const queryMarker = "MARKER-QUERY-c1d2";
        const resultMsgMarker = "MARKER-RESULTMSG-e3f4";
        const serviceKeyMarker = "MARKER-SERVICEKEY-a5b6";
        const errorSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => undefined);
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
            permissionList: () => {
                const failedEnvelope = envelope("ERROR-99", []);
                failedEnvelope.header.resultMsg = resultMsgMarker;
                return jsonResponse(failedEnvelope);
            },
        });
        const result = await callTool(
            "search_drugs",
            { query: queryMarker },
            serviceKeyMarker
        );
        expect(result.isError).toBe(true);
        expect(result.structuredContent).toBeUndefined();
        expect(contentText(result)).toBe(SEARCH_OUTAGE);
        expectNoMarkers(result, [
            queryMarker,
            resultMsgMarker,
            serviceKeyMarker,
        ]);
        expect(errorSpy).toHaveBeenCalled();
        for (const call of errorSpy.mock.calls) {
            for (const argument of call) {
                expectNoMarkers(argument, [
                    queryMarker,
                    resultMsgMarker,
                    serviceKeyMarker,
                ]);
            }
        }
    });
});
