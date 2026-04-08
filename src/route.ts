import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod";
import {
    getPermissionDrugDetail,
    searchEasyDrugs,
    searchPermissionDrugs,
    transformEasyDrugToDetail,
    transformEasyDrugToSummary,
    transformPermissionDrugToSummary,
    transformPermissionToDetail,
} from "./api";
import type { DrugSummary } from "./types";
import {
    readDrugDetailInputSchema,
    readDrugDetailOutputSchema,
    searchDrugsInputSchema,
    searchDrugsOutputSchema,
} from "./schema";
export interface McpBindings {
    MFDS_SERVICE_KEY: string;
}

/**
 * Creates an MCP server instance with the given bindings.
 * @param bindings - The bindings containing the API key
 */
export function createMcpServer(bindings: McpBindings): McpServer {
    const apiKey = bindings.MFDS_SERVICE_KEY;

    const app = new McpServer({
        name: "Korea Drug Info MCP Server",
        version: "1.0.0",
    });

    // Tool: search_drugs

    app.registerTool(
        "search_drugs",
        {
            inputSchema: searchDrugsInputSchema,
            //outputSchema: searchDrugsOutputSchema,
            annotations: {
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
                readOnlyHint: true,
                title: "Search for drugs",
            },
            description:
                "Search for drugs by name, manufacturer, or ingredient. Returns a list of drugs with basic information.",
            title: "Search Drugs",
        },
        async (input) => {
            input satisfies z.input<typeof searchDrugsInputSchema>;
            const { query, manufacturer, ingredient, source } = input;

            let results: DrugSummary[] = [];

            // Strategy:
            // 1. If source is 'all' and no ingredient specified, try EasyDrug.
            // 2. If EasyDrug returns results, use them.
            // 3. If no results or source is 'permission_only' or ingredient is specified, try PermissionInfo.

            if (source === "all" && !ingredient) {
                try {
                    const easyDrugs = await searchEasyDrugs(apiKey, {
                        itemName: query,
                        entpName: manufacturer ?? undefined,
                    } as Parameters<typeof searchEasyDrugs>[1]);
                    if (easyDrugs.length > 0) {
                        results = easyDrugs.map(transformEasyDrugToSummary);
                    }
                } catch (e) {
                    console.error("EasyDrug Search failed:", e);
                }
            }

            if (results.length === 0) {
                try {
                    const permDrugs = await searchPermissionDrugs(apiKey, {
                        item_name: query,
                        entp_name: manufacturer ?? undefined,
                        item_ingr_name: ingredient ?? undefined,
                    } as Parameters<typeof searchPermissionDrugs>[1]);
                    results = permDrugs.map(transformPermissionDrugToSummary);
                } catch (e) {
                    console.error("PermissionInfo Search failed:", e);
                }
            }

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(results, null, 2),
                    },
                ],
                isError: false,
            };
        }
    );

    // Tool: read_drug_detail

    app.registerTool(
        "read_drug_detail",
        {
            inputSchema: readDrugDetailInputSchema,
            //outputSchema: readDrugDetailOutputSchema,
            annotations: {
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
                readOnlyHint: true,
                title: "Get drug details",
            },
            description:
                "Get detailed information about a specific drug using its ID (Item Sequence Number).",
            title: "Read Drug Detail",
        },
        async (input) => {
            input satisfies z.input<typeof readDrugDetailInputSchema>;
            const { id } = input;

            // Try EasyDrug Detail (by searching with itemSeq)
            try {
                const easyDrugs = await searchEasyDrugs(apiKey, {
                    itemSeq: id,
                });
                const firstDrug = easyDrugs[0];
                if (firstDrug) {
                    const detail = transformEasyDrugToDetail(firstDrug);
                    return {
                        content: [],
                        isError: false,
                        structuredContent: {
                            detail,
                        } satisfies z.output<typeof readDrugDetailOutputSchema>,
                    };
                }
            } catch (e) {
                console.error("EasyDrug Detail lookup failed:", e);
            }

            // Fallback to Permission Detail
            try {
                const permDetail = await getPermissionDrugDetail(apiKey, {
                    item_seq: id,
                });
                if (permDetail) {
                    const detail = transformPermissionToDetail(permDetail);
                    return {
                        content: [
                            {
                                type: "text",
                                text: JSON.stringify(detail, null, 2),
                            },
                        ],
                        isError: false,
                    };
                }
            } catch (e) {
                console.error("Permission Detail lookup failed:", e);
            }

            return {
                content: [
                    {
                        type: "text",
                        text: "Drug details not found",
                    },
                ],
                isError: true,
            };
        }
    );

    return app;
}
