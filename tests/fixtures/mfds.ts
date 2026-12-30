import { vi } from "vitest";

export const SERVICE_KEY = "test-service-key";

export const EASY_DRUG_LIST_PATH = "getDrbEasyDrugList";
export const PERMISSION_LIST_PATH = "getDrugPrdtPrmsnInq08";
export const PERMISSION_DETAIL_PATH = "getDrugPrdtPrmsnDtlInq08";

export interface MfdsEnvelope {
    header: { resultCode: string; resultMsg: string };
    body?: {
        pageNo?: number;
        totalCount?: number;
        numOfRows?: number;
        items?: unknown[] | null;
    };
}

export function envelope(
    resultCode = "00",
    items: unknown[] | null = []
): MfdsEnvelope {
    return {
        header: { resultCode, resultMsg: "NORMAL SERVICE" },
        body: {
            pageNo: 1,
            totalCount: items?.length ?? 0,
            numOfRows: 10,
            items,
        },
    };
}

export function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

export const EASY_DRUG_ITEM = {
    entpName: "한국유나이티드제약",
    itemName: "콘서타OROS서방정27mg",
    itemSeq: "200507641",
    efcyQesitm: "주의력결핍 과잉행동장애(ADHD)의 치료",
    useMethodQesitm: "성인: 1일 1회 아침 식사 후 복용",
    atpnWarnQesitm: "경고",
    atpnQesitm: "주의사항",
    intrcQesitm: "상호작용",
    seQesitm: "부작용",
    depositMethodQesitm: "보관방법",
    openDe: "2005-12-01",
    updateDe: "2026-01-01",
    itemImage: null,
};

export const PERMISSION_LIST_ITEM = {
    ENTP_NAME: "한국유나이티드제약",
    ITEM_NAME: "콘서타OROS서방정27mg",
    ITEM_SEQ: "200507641",
    PRDLST_STDR_CODE: "200507641",
    ITEM_INGR_NAME: "메틸페니데이트염산염",
    PRDUCT_PRMISN_NO: "200507641",
    ENTP_NO: "20050123",
    SPCLTY_PBLC: "전문의약품",
    BIZRNO: "123-45-67890",
};

export const PERMISSION_DETAIL_ITEM = {
    ITEM_NAME: "콘서타OROS서방정27mg",
    ENTP_NAME: "한국유나이티드제약",
    ITEM_PERMIT_DATE: "2005-12-01",
    ENTP_NO: "20050123",
    BAR_CODE: "8801234567890",
    ITEM_SEQ: "200507641",
    START_CHANGE_DATE: "2024-01-01",
    END_CHANGE_DATE: "2026-12-31",
    EDI_CODE: "200507641",
    ATC_CODE: "N06BA04",
    BIZRNO: "123-45-67890",
    RARE_DRUG_YN: "N",
    MAIN_ITEM_INGR: "메틸페니데이트염산염",
    VALID_TERM: "36개월",
    EE_DOC_DATA: "<root>주의력결핍 과잉행동장애의 치료</root>",
    UD_DOC_DATA: "<root>1일 1회 아침 복용</root>",
    NB_DOC_DATA: "<root>주의사항</root>",
};

export type MfdsRoute = "easyDrugList" | "permissionList" | "permissionDetail";

export type MfdsHandlers = Partial<
    Record<MfdsRoute, () => Response | Promise<Response>>
>;

function routeOf(url: string): MfdsRoute | undefined {
    if (url.includes(EASY_DRUG_LIST_PATH)) return "easyDrugList";
    if (url.includes(PERMISSION_LIST_PATH)) return "permissionList";
    if (url.includes(PERMISSION_DETAIL_PATH)) return "permissionDetail";
    return undefined;
}

/**
 * Stubs the global fetch with MFDS URL-routed fixtures and returns the mock so
 * tests can assert call counts and URLs. Callers restore globals in afterEach.
 */
export function stubMfdsFetch(
    handlers: MfdsHandlers
): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn<
        (input: unknown, init?: unknown) => Promise<Response>
    >(async (input, _init) => {
        const url = typeof input === "string" ? input : String(input);
        const route = routeOf(url);
        const handler = route === undefined ? undefined : handlers[route];
        if (handler === undefined) {
            throw new Error(`No MFDS fixture for ${url}`);
        }
        return handler();
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}
