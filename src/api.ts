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
    "http://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList";
const PERMISSION_BASE_URL =
    "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService07";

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

async function fetchJson<T>(
    url: string,
    schema: z.ZodType<T>
): Promise<T | null> {
    const response = await fetch(url);
    if (response.status === 404) {
        return null; // Not found is treated as null result
    }
    if (!response.ok) {
        throw new Error(
            `API Request failed: ${response.status} ${response.statusText}`
        );
    }
    const data = await response.json();
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
        console.error(
            "Zod Validation Error:",
            JSON.stringify(z.treeifyError(parsed.error), null, 2)
        );
        console.error("Data received:", JSON.stringify(data, null, 2));
        throw new Error("Failed to parse API response");
    }
    return parsed.data;
}

export async function searchEasyDrugs(
    serviceKey: string,
    query: {
        itemName?: string | undefined;
        entpName?: string | undefined;
        itemSeq?: string | undefined;
    }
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
    const data = await fetchJson(url, EasyDrugResponseSchema);
    return data?.body?.items || [];
}

export async function searchPermissionDrugs(
    serviceKey: string,
    query: {
        item_name?: string | undefined;
        entp_name?: string | undefined;
        item_ingr_name?: string | undefined;
    }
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
    const data = await fetchJson(url, PermissionDrugListResponseSchema);
    return data?.body?.items || [];
}

export async function getPermissionDrugDetail(
    serviceKey: string,
    query: { item_seq?: string; item_name?: string }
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

    try {
        const data = await fetchJson(url, PermissionDrugDetailResponseSchema);
        return data?.body?.items?.[0] || null;
    } catch (e) {
        console.error("Failed to fetch detail with PrmsnDtInq06", e);
        return null;
    }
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
        efficacy: cleanText(item.EE_DOC_DATA ?? undefined),
        usage: cleanText(item.UD_DOC_DATA ?? undefined),
        precautions: cleanText(item.NB_DOC_DATA ?? undefined),
    };
}
