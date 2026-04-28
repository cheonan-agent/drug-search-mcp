import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type * as z from "zod";
import { type searchDrugsOutputSchema } from "./src/schema";

function assert(
    condition: any,
    message: string = "Assertion failed"
): asserts condition {
    if (!condition) {
        throw new Error(message);
    }
}

const client = new Client({ name: "test-client", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(
    new URL("http://localhost:5173/mcp")
);
await client.connect(transport);
console.log("✅ connected");

// 1. 약 검색
const searchResult = await client.callTool({
    name: "search_drugs",
    arguments: { query: "콘서타" },
});
console.log("🔍 search_drugs:", JSON.stringify(searchResult, null, 2));
assert(
    searchResult.content instanceof Array,
    "search_drugs did not return content"
);
// 검색 결과에서 첫 번째 id 추출
const content = JSON.parse(searchResult.content[0].text || "[]") as z.output<
    typeof searchDrugsOutputSchema
>;
const data = content.results[0]!;
const firstId = data.id;
console.log("첫 번째 id:", firstId);

// 2. 상세 조회
if (firstId) {
    const detailResult = await client.callTool({
        name: "read_drug_detail",
        arguments: { id: firstId },
    });
    console.log("📋 read_drug_detail:", JSON.stringify(detailResult, null, 2));
}

await client.close();
