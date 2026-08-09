import { deepStrictEqual } from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type * as z from "zod";
import type { searchDrugsOutputSchema } from "./src/schema.ts";

function assert(
    condition: any,
    message: string = "Assertion failed"
): asserts condition {
    if (!condition) {
        throw new Error(message);
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function textContent(result: unknown): string {
    assert(isRecord(result), "expected a tool result object");
    assert(Array.isArray(result.content), "expected content array");
    const first = result.content[0];
    assert(
        isRecord(first) && typeof first.text === "string",
        "expected text content"
    );
    return first.text;
}

const client = new Client({ name: "test-client", version: "1.0.0" });
const mcpUrl = process.env.MCP_URL ?? "http://localhost:5173/mcp";
const transport = new StreamableHTTPClientTransport(new URL(mcpUrl));
await client.connect(transport);
console.log("connected");

// 1. 약 검색
const searchResult = await client.callTool({
    name: "search_drugs",
    arguments: { query: "콘서타" },
});
console.log("search_drugs:", JSON.stringify(searchResult, null, 2));
assert(isRecord(searchResult), "unexpected search result");
assert(searchResult.isError !== true, "search_drugs returned isError");
const searchText = textContent(searchResult);
const searchOutput: z.output<typeof searchDrugsOutputSchema> =
    JSON.parse(searchText);
assert(Array.isArray(searchOutput.results), "search results is not an array");
// 검색 결과에서 첫 번째 id 추출
const firstId = searchOutput.results[0]?.id;
assert(
    typeof firstId === "string" && firstId.length > 0,
    "first search result id is empty"
);
assert(
    "structuredContent" in searchResult,
    "search_drugs returned no structuredContent"
);
deepStrictEqual(JSON.parse(searchText), searchResult.structuredContent);

// 2. 상세 조회
if (firstId) {
    const detailResult = await client.callTool({
        name: "read_drug_detail",
        arguments: { id: firstId },
    });
    console.log("read_drug_detail:", JSON.stringify(detailResult, null, 2));
    assert(isRecord(detailResult), "unexpected detail result");
    assert(detailResult.isError !== true, "read_drug_detail returned isError");
    assert(
        "structuredContent" in detailResult,
        "read_drug_detail returned no structuredContent"
    );
    assert(
        isRecord(detailResult.structuredContent) &&
            isRecord(detailResult.structuredContent.detail),
        "detail is not an object"
    );
    const detailText = textContent(detailResult);
    deepStrictEqual(JSON.parse(detailText), detailResult.structuredContent);
}

await client.close();
