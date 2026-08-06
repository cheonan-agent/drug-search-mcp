import * as z from "zod";
import {
    type DrugDetail,
    type DrugSummary,
    type EasyDrugItemSchema,
    EasyDrugResponseSchema,
    type PermissionDrugDetailItemSchema,
    PermissionDrugDetailResponseSchema,
    type PermissionDrugListItemSchema,
    PermissionDrugListResponseSchema,
} from "./types";
import { xmlToMarkdown } from "./xmltools";

const EASY_DRUG_BASE_URL =
    "https://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList";
const PERMISSION_BASE_URL =
    "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService07";

const REQUEST_TIMEOUT_MS = 8_000;

export interface ApiRequestOptions {
    cache?: Cache;
    cacheOrigin?: string;
    cacheTtlSeconds?: number;
    waitUntil?: (promise: Promise<unknown>) => void;
}

/**
 * Convert XML/HTML content with CDATA and tables to clean Markdown.
 * Uses xmlToMarkdown from xmltools.ts for comprehensive XML parsing.
 */
function cleanText(text?: string): string | undefined {
    if (!text) return undefined;

    // Wrap in a simple XML structure if not already wrapped
    const wrapped = text.trim().startsWith("<") ? text : `<root>${text}</root>`;

    const markdown = xmlToMarkdown(wrapped);

    // Return undefined if result is empty
    return markdown.trim() || undefined;
}

/**
 * Validates an MFDS envelope against its schema and requires a success result
 * code. The raw URL (which carries the service key) is never logged, and the
 * result message is only written to the server console for diagnostics.
 */
async function validateEnvelope<
    T extends { header: { resultCode: string; resultMsg: string } },
>(data: unknown, schema: z.ZodType<T>, endpointLabel: string): Promise<T> {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
        console.error(
            "Zod Validation Error:",
            JSON.stringify(z.treeifyError(parsed.error), null, 2)
        );
        throw new Error("Failed to parse API response");
    }
    const resultCode = parsed.data.header.resultCode;
    if (resultCode !== "00" && resultCode !== "INFO-000") {
        console.error(
            `MFDS ${endpointLabel} result message:`,
            parsed.data.header.resultMsg
        );
        throw new Error(
            `MFDS ${endpointLabel} failed with result code ${resultCode}`
        );
    }
    return parsed.data;
}

async function sha256Hex(input: string): Promise<string> {
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(input)
    );
    return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
}

/**
 * Builds the internal cache request for an upstream URL. The service key is
 * removed and the remaining (non-secret) parameters are sorted before the
 * SHA-256 digest, so the stored key never contains request text or the key.
 */
async function buildCacheRequest(
    upstreamUrl: string,
    cacheOrigin: string
): Promise<Request> {
    const url = new URL(upstreamUrl);
    url.searchParams.delete("serviceKey");
    url.searchParams.sort();
    const digestInput = `${url.pathname}?${url.searchParams.toString()}`;
    const hexDigest = await sha256Hex(digestInput);
    return new Request(`${cacheOrigin}/__mfds-cache/v1/${hexDigest}`, {
        method: "GET",
    });
}

async function fetchJson<
    T extends { header: { resultCode: string; resultMsg: string } },
>(
    url: string,
    schema: z.ZodType<T>,
    endpointLabel: string,
    options: ApiRequestOptions = {}
): Promise<T | null> {
    const { cache, cacheOrigin, cacheTtlSeconds } = options;
    const canCache =
        cache !== undefined &&
        cacheOrigin !== undefined &&
        cacheTtlSeconds !== undefined;
    const cacheRequest =
        canCache && cache !== undefined && cacheOrigin !== undefined
            ? await buildCacheRequest(url, cacheOrigin)
            : undefined;

    if (cacheRequest !== undefined && cache !== undefined) {
        try {
            const cached = await cache.match(cacheRequest);
            if (cached) {
                // Cached payloads must pass the same schema and result-code
                // checks as fresh responses; corrupt entries are discarded.
                return await validateEnvelope(
                    await cached.json(),
                    schema,
                    endpointLabel
                );
            }
        } catch (e) {
            console.error("MFDS cache read failed; bypassing cache", e);
            try {
                await cache.delete(cacheRequest);
            } catch {
                // Best-effort cleanup; the request proceeds against the origin.
            }
        }
    }

    const response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 404) {
        return null; // Not found is treated as null result
    }
    if (!response.ok) {
        throw new Error(
            `API Request failed: ${response.status} ${response.statusText}`
        );
    }
    const data = await response.json();
    const parsed = await validateEnvelope(data, schema, endpointLabel);

    if (
        cacheRequest !== undefined &&
        cache !== undefined &&
        cacheTtlSeconds !== undefined
    ) {
        try {
            await cache.put(
                cacheRequest,
                new Response(JSON.stringify(parsed), {
                    headers: {
                        "Content-Type": "application/json",
                        "Cache-Control": `s-maxage=${cacheTtlSeconds}`,
                    },
                })
            );
        } catch (e) {
            console.error(
                "MFDS cache write failed; continuing without cache",
                e
            );
        }
    }
    return parsed;
}

export async function searchEasyDrugs(
    serviceKey: string,
    query: {
        itemName?: string | undefined;
        entpName?: string | undefined;
        itemSeq?: string | undefined;
    },
    options: ApiRequestOptions = {}
): Promise<z.infer<typeof EasyDrugItemSchema>[]> {
    const params = new URLSearchParams({
        serviceKey: serviceKey,
        type: "json",
        numOfRows: "10",
        pageNo: "1",
    });

    if (query.itemName) params.append("itemName", query.itemName);
    if (query.entpName) params.append("entpName", query.entpName);
    if (query.itemSeq) params.append("itemSeq", query.itemSeq);

    const url = `${EASY_DRUG_BASE_URL}?${params.toString()}`;
    const data = await fetchJson(
        url,
        EasyDrugResponseSchema,
        "EasyDrug list",
        options
    );
    return data?.body?.items || [];
}

export async function searchPermissionDrugs(
    serviceKey: string,
    query: {
        item_name?: string | undefined;
        entp_name?: string | undefined;
        item_ingr_name?: string | undefined;
    },
    options: ApiRequestOptions = {}
): Promise<z.infer<typeof PermissionDrugListItemSchema>[]> {
    const params = new URLSearchParams({
        serviceKey: serviceKey,
        type: "json",
        numOfRows: "10",
        pageNo: "1",
    });

    if (query.item_name) params.append("item_name", query.item_name);
    if (query.entp_name) params.append("entp_name", query.entp_name);
    if (query.item_ingr_name)
        params.append("item_ingr_name", query.item_ingr_name);

    const url = `${PERMISSION_BASE_URL}/getDrugPrdtPrmsnInq07?${params.toString()}`;
    const data = await fetchJson(
        url,
        PermissionDrugListResponseSchema,
        "PermissionInfo list",
        options
    );
    return data?.body?.items || [];
}

export async function getPermissionDrugDetail(
    serviceKey: string,
    query: { item_seq?: string; item_name?: string },
    options: ApiRequestOptions = {}
): Promise<z.infer<typeof PermissionDrugDetailItemSchema> | null> {
    const params = new URLSearchParams({
        serviceKey: serviceKey,
        type: "json",
        numOfRows: "1",
        pageNo: "1",
    });

    if (query.item_seq) params.append("item_seq", query.item_seq);
    else if (query.item_name) params.append("item_name", query.item_name);

    const url = `${PERMISSION_BASE_URL}/getDrugPrdtPrmsnDtlInq06?${params.toString()}`;
    const data = await fetchJson(
        url,
        PermissionDrugDetailResponseSchema,
        "PermissionInfo detail",
        options
    );
    return data?.body?.items?.[0] || null;
}

// --- Transformers ---

export function transformEasyDrugToSummary(
    item: z.infer<typeof EasyDrugItemSchema>
): DrugSummary {
    return {
        source: "EasyDrug",
        id: item.itemSeq || "",
        name: item.itemName || "Unknown",
        manufacturer: item.entpName || "Unknown",
        efficacySummary: `${cleanText(item.efcyQesitm)?.slice(0, 100)}...`,
    };
}

export function transformPermissionDrugToSummary(
    item: z.infer<typeof PermissionDrugListItemSchema>
): DrugSummary {
    return {
        source: "PermissionInfo",
        id: item.ITEM_SEQ || item.PRDLST_STDR_CODE || "",
        name: item.ITEM_NAME || "Unknown",
        manufacturer: item.ENTP_NAME || "Unknown",
        ingredients: item.ITEM_INGR_NAME || undefined,
        classification: item.SPCLTY_PBLC || undefined,
    };
}

export function transformEasyDrugToDetail(
    item: z.infer<typeof EasyDrugItemSchema>
): DrugDetail {
    return {
        source: "EasyDrug",
        id: item.itemSeq || "",
        name: item.itemName || "",
        manufacturer: item.entpName || "",
        efficacy: cleanText(item.efcyQesitm),
        usage: cleanText(item.useMethodQesitm),
        precautions: `${cleanText(item.atpnWarnQesitm)}\n${cleanText(item.atpnQesitm)}`,
        interactions: cleanText(item.intrcQesitm),
        sideEffects: cleanText(item.seQesitm),
        storage: cleanText(item.depositMethodQesitm),
        image: item.itemImage ?? undefined,
    };
}

export function transformPermissionToDetail(
    item: z.infer<typeof PermissionDrugDetailItemSchema>
): DrugDetail {
    return {
        source: "PermissionInfo",
        id: item.ITEM_SEQ || "",
        name: item.ITEM_NAME || "",
        manufacturer: item.ENTP_NAME || "",
        ingredients: cleanText(item.MAIN_ITEM_INGR || undefined),
        permitDate: cleanText(item.ITEM_PERMIT_DATE || undefined),
        cancelDate: item.CANCEL_DATE ? cleanText(item.CANCEL_DATE) : undefined,
        cancelName: item.CANCEL_DATE
            ? cleanText(item.CANCEL_NAME || undefined)
            : undefined,
        efficacy: cleanText(item.EE_DOC_DATA ?? undefined),
        usage: cleanText(item.UD_DOC_DATA ?? undefined),
        precautions: cleanText(item.NB_DOC_DATA ?? undefined),
    };
}
