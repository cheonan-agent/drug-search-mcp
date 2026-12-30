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
    "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08";

// MFDS usually answers within 2 seconds but sometimes never responds, so a
// short timeout with retries recovers faster than one long wait.
const REQUEST_TIMEOUT_MS = 3_000;
const MAX_ATTEMPTS = 3;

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
 * code. The raw URL (which carries the service key), response payloads, and
 * caught errors are never logged; only fixed codes and endpoint labels are.
 */
async function validateEnvelope<
    T extends { header: { resultCode: string; resultMsg: string } },
>(data: unknown, schema: z.ZodType<T>, endpointLabel: string): Promise<T> {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
        console.error("MFDS_RESPONSE_VALIDATION_FAILED", endpointLabel);
        throw new Error("Failed to parse API response");
    }
    const resultCode = parsed.data.header.resultCode;
    if (resultCode !== "00" && resultCode !== "INFO-000") {
        console.error("MFDS_RESULT_CODE_FAILED", endpointLabel);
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

/**
 * Fetches an MFDS URL and reads its body, retrying dropped connections,
 * timeouts, and 5xx responses. Other statuses are returned to the caller.
 */
async function fetchWithRetry(
    url: string
): Promise<{ response: Response; body: string }> {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, {
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
            // The body is read here so that a stall mid-body is retried too.
            const body = await response.text();
            if (response.status < 500 || attempt === MAX_ATTEMPTS) {
                return { response, body };
            }
        } catch (error) {
            if (attempt === MAX_ATTEMPTS) throw error;
        }
    }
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
        } catch {
            console.error("MFDS_CACHE_READ_FAILED");
            try {
                await cache.delete(cacheRequest);
            } catch {
                // Best-effort cleanup; the request proceeds against the origin.
            }
        }
    }

    const { response, body } = await fetchWithRetry(url);
    if (response.status === 404) {
        return null; // Not found is treated as null result
    }
    if (!response.ok) {
        throw new Error(
            `API Request failed: ${response.status} ${response.statusText}`
        );
    }
    const data: unknown = JSON.parse(body);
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
        } catch {
            console.error("MFDS_CACHE_WRITE_FAILED");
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

    const url = `${PERMISSION_BASE_URL}/getDrugPrdtPrmsnInq08?${params.toString()}`;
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

    const url = `${PERMISSION_BASE_URL}/getDrugPrdtPrmsnDtlInq08?${params.toString()}`;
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
