import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod";
import {
    getPermissionDrugDetail,
    searchEasyDrugs,
    searchPermissionDrugs,
    transformEasyDrugToDetail,
    transformEasyDrugToSummary,
    transformPermissionDrugToSummary,
    transformPermissionToDetail,
    type ApiRequestOptions,
} from "./api";
import type { DrugDetail, DrugSummary } from "./types";
import {
    DISCLAIMER,
    readDrugDetailInputSchema,
    readDrugDetailOutputSchema,
    searchDrugsInputSchema,
    searchDrugsOutputSchema,
} from "./schema";

export interface McpBindings {
    MFDS_SERVICE_KEY: string;
}

export interface McpRuntime {
    cache?: Cache;
    cacheOrigin?: string;
    waitUntil?: (promise: Promise<unknown>) => void;
}

const SEARCH_CACHE_TTL_SECONDS = 86_400; // 24 hours
const DETAIL_CACHE_TTL_SECONDS = 172_800; // 48 hours

function searchSuccess(results: DrugSummary[]): CallToolResult {
    const structuredContent = {
        results,
        disclaimer: DISCLAIMER,
    } satisfies z.output<typeof searchDrugsOutputSchema>;
    return {
        content: [
            {
                type: "text",
                text: JSON.stringify(structuredContent, null, 2),
            },
        ],
        structuredContent,
        isError: false,
    };
}

function detailSuccess(detail: DrugDetail): CallToolResult {
    const structuredContent = {
        detail,
        disclaimer: DISCLAIMER,
    } satisfies z.output<typeof readDrugDetailOutputSchema>;
    return {
        content: [
            {
                type: "text",
                text: JSON.stringify(structuredContent, null, 2),
            },
        ],
        structuredContent,
        isError: false,
    };
}

/**
 * Creates an MCP server instance with the given bindings.
 * @param bindings - The bindings containing the API key
 * @param runtime - Optional cache/transport runtime options
 */
export function createMcpServer(
    bindings: McpBindings,
    runtime: McpRuntime = {}
): McpServer {
    const apiKey = bindings.MFDS_SERVICE_KEY;

    const apiOptions = (cacheTtlSeconds: number): ApiRequestOptions => ({
        cache: runtime.cache,
        cacheOrigin: runtime.cacheOrigin,
        cacheTtlSeconds,
        waitUntil: runtime.waitUntil,
    });

    const app = new McpServer({
        name: "Korea Drug Info MCP Server",
        version: "1.0.0",
    });

    // Tool: search_drugs

    app.registerTool(
        "search_drugs",
        {
            inputSchema: searchDrugsInputSchema,
            outputSchema: searchDrugsOutputSchema,
            annotations: {
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
                readOnlyHint: true,
                title: "Search for drugs",
            },
            description:
                "Search public Korean drug information from MFDS by drug name, manufacturer, or ingredient. General reference only; not medical advice. Do not include personal or health information. Free best-effort service; availability and accuracy are not guaranteed. Terms: https://drug-search-mcp.condev.workers.dev/terms Privacy: https://drug-search-mcp.condev.workers.dev/privacy",
            title: "Search Drugs",
        },
        async (input) => {
            input satisfies z.input<typeof searchDrugsInputSchema>;
            const { query, manufacturer, ingredient, source } = input;

            // Strategy:
            // 1. If source is 'all' and no ingredient specified, try EasyDrug.
            // 2. If EasyDrug returns results, use them immediately.
            // 3. Otherwise PermissionInfo is the authoritative fallback: a
            //    successful (even empty) PermissionInfo response is the real
            //    result, while a PermissionInfo failure is an operational error.
            if (source === "all" && !ingredient) {
                try {
                    const easyDrugs = await searchEasyDrugs(
                        apiKey,
                        {
                            itemName: query,
                            entpName: manufacturer ?? undefined,
                        },
                        apiOptions(SEARCH_CACHE_TTL_SECONDS)
                    );
                    if (easyDrugs.length > 0) {
                        return searchSuccess(
                            easyDrugs.map(transformEasyDrugToSummary)
                        );
                    }
                } catch {
                    console.error("MFDS_EASY_DRUG_SEARCH_FAILED");
                }
            }

            try {
                const permDrugs = await searchPermissionDrugs(
                    apiKey,
                    {
                        item_name: query,
                        entp_name: manufacturer ?? undefined,
                        item_ingr_name: ingredient ?? undefined,
                    },
                    apiOptions(SEARCH_CACHE_TTL_SECONDS)
                );
                return searchSuccess(
                    permDrugs.map(transformPermissionDrugToSummary)
                );
            } catch {
                console.error("MFDS_PERMISSION_SEARCH_FAILED");
            }

            return {
                content: [
                    {
                        type: "text",
                        text: "Drug search is temporarily unavailable because the MFDS data source failed.",
                    },
                ],
                isError: true,
            };
        }
    );

    // Tool: read_drug_detail

    app.registerTool(
        "read_drug_detail",
        {
            inputSchema: readDrugDetailInputSchema,
            outputSchema: readDrugDetailOutputSchema,
            annotations: {
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
                readOnlyHint: true,
                title: "Get drug details",
            },
            description:
                "Read public MFDS drug details by item sequence number. General reference only; not medical advice. Verify important information with MFDS and a qualified doctor or pharmacist. Do not include personal or health information. Free best-effort service. Terms: https://drug-search-mcp.condev.workers.dev/terms Privacy: https://drug-search-mcp.condev.workers.dev/privacy",
            title: "Read Drug Detail",
        },
        async (input) => {
            input satisfies z.input<typeof readDrugDetailInputSchema>;
            const { id } = input;

            // EasyDrug detail (searched by itemSeq) is used immediately on a hit.
            try {
                const easyDrugs = await searchEasyDrugs(
                    apiKey,
                    { itemSeq: id },
                    apiOptions(DETAIL_CACHE_TTL_SECONDS)
                );
                const firstDrug = easyDrugs[0];
                if (firstDrug) {
                    return detailSuccess(transformEasyDrugToDetail(firstDrug));
                }
            } catch {
                console.error("MFDS_EASY_DRUG_DETAIL_FAILED");
            }

            // PermissionInfo is the authoritative fallback.
            let permissionSucceeded = false;
            try {
                const permDetail = await getPermissionDrugDetail(
                    apiKey,
                    { item_seq: id },
                    apiOptions(DETAIL_CACHE_TTL_SECONDS)
                );
                permissionSucceeded = true;
                if (permDetail) {
                    return detailSuccess(
                        transformPermissionToDetail(permDetail)
                    );
                }
            } catch {
                console.error("MFDS_PERMISSION_DETAIL_FAILED");
            }

            if (permissionSucceeded) {
                // The authoritative source completed normally: the drug does
                // not exist (or has no detail entry).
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

            return {
                content: [
                    {
                        type: "text",
                        text: "Drug detail lookup is temporarily unavailable because the MFDS data source failed.",
                    },
                ],
                isError: true,
            };
        }
    );

    return app;
}
