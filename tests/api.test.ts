import { afterEach, assert, describe, expect, it, vi } from "vitest";

import {
    getPermissionDrugDetail,
    searchEasyDrugs,
    searchPermissionDrugs,
    transformPermissionDrugToSummary,
    transformPermissionToDetail,
} from "@/api";
import { PermissionDrugDetailItemSchema } from "@/types";

import {
    EASY_DRUG_ITEM,
    PERMISSION_DETAIL_ITEM,
    SERVICE_KEY,
    envelope,
    jsonResponse,
    stubMfdsFetch,
} from "./fixtures/mfds";
import {
    upstreamEasyDrugList,
    upstreamPermissionDetailItem,
    upstreamPermissionList,
} from "./fixtures/upstream";

const CACHE_ORIGIN = "https://worker.test";
const SEARCH_TTL = 86_400;
const DETAIL_TTL = 172_800;
const CACHE_URL_PATTERN =
    /^https:\/\/worker\.test\/__mfds-cache\/v1\/[0-9a-f]{64}$/;

/**
 * Minimal in-memory Cache double implementing the full Cache interface so it
 * can be passed wherever a `Cache` is expected without casts.
 */
class MemoryCache implements Cache {
    private store = new Map<string, Response>();
    private seenUrls: string[] = [];
    private deletedUrlList: string[] = [];
    private storedEntries: Array<{ url: string; response: Response }> = [];

    get urls(): readonly string[] {
        return this.seenUrls;
    }

    get deletedUrls(): readonly string[] {
        return this.deletedUrlList;
    }

    get entries(): ReadonlyArray<{ url: string; response: Response }> {
        return this.storedEntries;
    }

    private urlOf(request: RequestInfo | URL): string {
        if (typeof request === "string") return request;
        if (request instanceof URL) return request.href;
        return request.url;
    }

    async match(request: RequestInfo | URL): Promise<Response | undefined> {
        const url = this.urlOf(request);
        this.seenUrls.push(url);
        const hit = this.store.get(url);
        return hit?.clone();
    }

    async put(request: RequestInfo | URL, response: Response): Promise<void> {
        const url = this.urlOf(request);
        this.seenUrls.push(url);
        const clone = response.clone();
        this.store.set(url, clone);
        this.storedEntries.push({ url, response: clone });
    }

    async delete(request: RequestInfo | URL): Promise<boolean> {
        const url = this.urlOf(request);
        this.seenUrls.push(url);
        this.deletedUrlList.push(url);
        return this.store.delete(url);
    }

    async keys(request?: RequestInfo | URL): Promise<ReadonlyArray<Request>> {
        const urls =
            request === undefined
                ? [...this.store.keys()]
                : this.store.has(this.urlOf(request))
                  ? [this.urlOf(request)]
                  : [];
        return urls.map((url) => new Request(url));
    }

    async matchAll(
        request?: RequestInfo | URL
    ): Promise<ReadonlyArray<Response>> {
        if (request === undefined) {
            return [...this.store.values()].map((response) => response.clone());
        }
        const hit = this.store.get(this.urlOf(request));
        return hit === undefined ? [] : [hit.clone()];
    }

    async add(request: RequestInfo | URL): Promise<void> {
        const response = await fetch(request);
        await this.put(request, response);
    }

    async addAll(requests: RequestInfo[]): Promise<void> {
        for (const request of requests) {
            await this.add(request);
        }
    }

    /** Test-only: overwrite a stored entry with raw body bytes. */
    async corrupt(url: string, body: string): Promise<void> {
        this.store.set(
            url,
            new Response(body, {
                headers: { "Content-Type": "application/json" },
            })
        );
    }
}

function firstEntry(cache: MemoryCache): {
    url: string;
    response: Response;
} {
    const entry = cache.entries[0];
    assert(entry !== undefined, "expected a stored cache entry");
    return entry;
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("MFDS caching", () => {
    it("reuses a successful response for an identical search request", async () => {
        const fetchMock = stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        const first = await searchEasyDrugs(
            SERVICE_KEY,
            { itemName: "콘서타" },
            options
        );
        const second = await searchEasyDrugs(
            SERVICE_KEY,
            { itemName: "콘서타" },
            options
        );
        expect(first).toHaveLength(1);
        expect(second).toEqual(first);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        // The cached entry carries the 24-hour s-maxage.
        expect(firstEntry(cache).response.headers.get("Cache-Control")).toBe(
            "s-maxage=86400"
        );
        // Both calls addressed the same digest-based cache URL.
        expect(new Set(cache.urls).size).toBe(1);
    });

    it("caches detail responses for 48 hours", async () => {
        const fetchMock = stubMfdsFetch({
            permissionDetail: () =>
                jsonResponse(envelope("00", [PERMISSION_DETAIL_ITEM])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: DETAIL_TTL,
        };
        const first = await getPermissionDrugDetail(
            SERVICE_KEY,
            { item_seq: "200507641" },
            options
        );
        const second = await getPermissionDrugDetail(
            SERVICE_KEY,
            { item_seq: "200507641" },
            options
        );
        expect(first?.ITEM_SEQ).toBe("200507641");
        expect(second).toEqual(first);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(firstEntry(cache).response.headers.get("Cache-Control")).toBe(
            "s-maxage=172800"
        );
    });

    it("uses a separate cache entry when a non-secret parameter differs", async () => {
        const fetchMock = stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        await searchEasyDrugs(SERVICE_KEY, { itemName: "콘서타" }, options);
        await searchEasyDrugs(SERVICE_KEY, { itemName: "리리카" }, options);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(new Set(cache.urls).size).toBe(2);
    });

    it("builds digest-only cache URLs that hide the service key and request text", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        await searchEasyDrugs(SERVICE_KEY, { itemName: "콘서타" }, options);
        const cacheUrl = cache.urls[0];
        assert(cacheUrl !== undefined, "expected a cache request");
        expect(cacheUrl).toMatch(CACHE_URL_PATTERN);
        expect(cacheUrl).not.toContain(SERVICE_KEY);
        expect(cacheUrl).not.toContain("itemName");
        expect(cacheUrl).not.toContain("콘서타");
    });

    it("caches successful empty responses so repeated misses do not hit MFDS", async () => {
        const fetchMock = stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        const first = await searchEasyDrugs(
            SERVICE_KEY,
            { itemName: "없는약" },
            options
        );
        const second = await searchEasyDrugs(
            SERVICE_KEY,
            { itemName: "없는약" },
            options
        );
        expect(first).toEqual([]);
        expect(second).toEqual([]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("does not cache HTTP or result-code failures", async () => {
        stubMfdsFetch({
            easyDrugList: () => new Response("boom", { status: 500 }),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        await expect(
            searchEasyDrugs(SERVICE_KEY, { itemName: "콘서타" }, options)
        ).rejects.toThrow("API Request failed: 500");
        expect(cache.entries).toHaveLength(0);

        stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("ERROR-99", null)),
        });
        await expect(
            searchEasyDrugs(SERVICE_KEY, { itemName: "콘서타" }, options)
        ).rejects.toThrow(
            "MFDS EasyDrug list failed with result code ERROR-99"
        );
        expect(cache.entries).toHaveLength(0);
    });

    it("deletes a corrupt cached entry and refetches from the origin", async () => {
        const fetchMock = stubMfdsFetch({
            easyDrugList: () => jsonResponse(envelope("00", [EASY_DRUG_ITEM])),
        });
        const cache = new MemoryCache();
        const options = {
            cache,
            cacheOrigin: CACHE_ORIGIN,
            cacheTtlSeconds: SEARCH_TTL,
        };
        await searchEasyDrugs(SERVICE_KEY, { itemName: "콘서타" }, options);
        const cacheUrl = cache.urls[0];
        assert(cacheUrl !== undefined, "expected a cache request");
        await cache.corrupt(cacheUrl, "{not valid json");
        const result = await searchEasyDrugs(
            SERVICE_KEY,
            { itemName: "콘서타" },
            options
        );
        expect(result).toHaveLength(1);
        // Prime fetch plus the refetch after the corrupt entry was discarded.
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(cache.deletedUrls).toEqual([cacheUrl]);
    });
});

describe("MFDS request behavior", () => {
    it("treats HTTP 404 as an empty result", async () => {
        stubMfdsFetch({
            easyDrugList: () => new Response("Not Found", { status: 404 }),
        });
        const result = await searchEasyDrugs(SERVICE_KEY, { itemName: "x" });
        expect(result).toEqual([]);
    });

    it("gives up after three stalled attempts of 3 seconds each", async () => {
        // A fresh, already expired signal per attempt stands in for the wait.
        const timeoutSpy = vi
            .spyOn(AbortSignal, "timeout")
            .mockImplementation(() =>
                AbortSignal.abort(new Error("timed out"))
            );
        const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
            init?.signal?.throwIfAborted();
            return jsonResponse(upstreamPermissionList);
        });
        vi.stubGlobal("fetch", fetchMock);

        await expect(
            searchPermissionDrugs(SERVICE_KEY, { item_name: "콘서타" })
        ).rejects.toThrow("timed out");
        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(timeoutSpy.mock.calls).toEqual([[3_000], [3_000], [3_000]]);
    });

    it.each<[string, () => Response]>([
        [
            "a dropped connection",
            () => {
                throw new TypeError("Network connection lost.");
            },
        ],
        ["a 5xx response", () => new Response("boom", { status: 503 })],
        [
            "a body that breaks off",
            () =>
                new Response(
                    new ReadableStream({
                        start: (stream) => stream.error(new Error("reset")),
                    })
                ),
        ],
    ])("recovers on the next attempt after %s", async (_name, fail) => {
        const fetchMock = stubMfdsFetch({
            permissionList: () =>
                fetchMock.mock.calls.length === 1
                    ? fail()
                    : jsonResponse(upstreamPermissionList),
        });
        const items = await searchPermissionDrugs(SERVICE_KEY, {
            item_name: "콘서타",
        });
        expect(items).toHaveLength(4);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([401, 429])(
        "does not spend quota retrying a %i response",
        async (status) => {
            const fetchMock = stubMfdsFetch({
                permissionList: () => new Response("denied", { status }),
            });
            await expect(
                searchPermissionDrugs(SERVICE_KEY, { item_name: "콘서타" })
            ).rejects.toThrow(`API Request failed: ${status}`);
            expect(fetchMock).toHaveBeenCalledTimes(1);
        }
    );

    it("treats a real EasyDrug empty response as an empty result", async () => {
        stubMfdsFetch({
            easyDrugList: () => jsonResponse(upstreamEasyDrugList),
        });
        const result = await searchEasyDrugs(SERVICE_KEY, {
            itemName: "콘서타",
        });
        expect(result).toEqual([]);
    });

    // Full URLs are spelled out on purpose: MFDS retires old service versions,
    // so a wrong service or operation name must fail here.
    it("sends the exact request for each MFDS operation", async () => {
        const fetchMock = stubMfdsFetch({
            easyDrugList: () => jsonResponse(upstreamEasyDrugList),
            permissionList: () => jsonResponse(upstreamEasyDrugList),
            permissionDetail: () => jsonResponse(upstreamEasyDrugList),
        });
        await searchEasyDrugs(SERVICE_KEY, {
            itemName: "콘서타",
            entpName: "한국얀센",
            itemSeq: "201501271",
        });
        await searchPermissionDrugs(SERVICE_KEY, {
            item_name: "콘서타",
            entp_name: "한국얀센",
            item_ingr_name: "Methylphenidate",
        });
        await getPermissionDrugDetail(SERVICE_KEY, { item_seq: "201501271" });

        const requests = fetchMock.mock.calls.map(([input]) => {
            const url = new URL(String(input));
            return {
                endpoint: url.origin + url.pathname,
                params: Object.fromEntries(url.searchParams),
            };
        });
        expect(requests).toEqual([
            {
                endpoint:
                    "https://apis.data.go.kr/1471000/DrbEasyDrugInfoService/getDrbEasyDrugList",
                params: {
                    serviceKey: SERVICE_KEY,
                    type: "json",
                    numOfRows: "10",
                    pageNo: "1",
                    itemName: "콘서타",
                    entpName: "한국얀센",
                    itemSeq: "201501271",
                },
            },
            {
                endpoint:
                    "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08/getDrugPrdtPrmsnInq08",
                params: {
                    serviceKey: SERVICE_KEY,
                    type: "json",
                    numOfRows: "10",
                    pageNo: "1",
                    item_name: "콘서타",
                    entp_name: "한국얀센",
                    item_ingr_name: "Methylphenidate",
                },
            },
            {
                endpoint:
                    "https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08/getDrugPrdtPrmsnDtlInq08",
                params: {
                    serviceKey: SERVICE_KEY,
                    type: "json",
                    numOfRows: "1",
                    pageNo: "1",
                    item_seq: "201501271",
                },
            },
        ]);
    });

    it("round-trips real upstream Korean text intact", async () => {
        stubMfdsFetch({
            permissionList: () => jsonResponse(upstreamPermissionList),
        });
        const items = await searchPermissionDrugs(SERVICE_KEY, {
            item_name: "콘서타",
        });
        assert(items[0] !== undefined, "expected an upstream item");
        expect(items[0].ITEM_NAME).toBe(
            "콘서타OROS서방정36밀리그램(메틸페니데이트염산염)"
        );
        expect(items[0].ENTP_NAME).toBe("(주)한국얀센");
        // The transformed summary and its JSON mirror keep the Korean intact —
        // no \uXXXX escaping or charset corruption anywhere in the pipeline.
        const summary = transformPermissionDrugToSummary(items[0]);
        expect(summary.name).toBe(
            "콘서타OROS서방정36밀리그램(메틸페니데이트염산염)"
        );
        expect(JSON.stringify(summary)).toContain("콘서타OROS서방정36밀리그램");
    });

    it("converts real upstream doc XML to markdown without tag leakage", () => {
        // The real item is validated through the schema, then transformed —
        // this locks the XML→Markdown conversion against the actual MFDS
        // document format (DOC/SECTION/ARTICLE/PARAGRAPH + CDATA + tables).
        const item = PermissionDrugDetailItemSchema.parse(
            upstreamPermissionDetailItem
        );
        const detail = transformPermissionToDetail(item);
        assert(detail.efficacy !== undefined, "expected efficacy markdown");
        expect(detail.efficacy).toContain("주의력결핍과잉행동장애");
        expect(detail.efficacy).not.toContain("<DOC");
        expect(detail.efficacy).not.toContain("<SECTION");
        assert(detail.usage !== undefined, "expected usage markdown");
        expect(detail.usage).toContain("1일 1회 오전에 경구 투여한다");
        expect(detail.usage).toContain("환자연령");
        expect(detail.usage).not.toContain("<tbody>");
        expect(detail.name).toBe(
            "콘서타OROS서방정36밀리그램(메틸페니데이트염산염)"
        );
        expect(detail.cancelDate).toBeUndefined();
        expect(detail.cancelName).toBeUndefined();
    });

    it("maps cancellation fields only when the drug is cancelled", () => {
        const item = PermissionDrugDetailItemSchema.parse({
            ITEM_SEQ: "200507641",
            ITEM_NAME: "콘서타OROS서방정27mg",
            ENTP_NAME: "한국유나이티드제약",
            CANCEL_DATE: "2025-06-01",
            CANCEL_NAME: "자진취하",
        });
        const detail = transformPermissionToDetail(item);
        expect(detail.cancelDate).toBe("2025-06-01");
        expect(detail.cancelName).toBe("자진취하");
    });

    it("omits cancellation fields for active drugs (upstream null/정상)", () => {
        const item = PermissionDrugDetailItemSchema.parse({
            ITEM_SEQ: "200507641",
            ITEM_NAME: "콘서타OROS서방정27mg",
            ENTP_NAME: "한국유나이티드제약",
            CANCEL_DATE: null,
            CANCEL_NAME: "정상",
        });
        const detail = transformPermissionToDetail(item);
        expect(detail.cancelDate).toBeUndefined();
        expect(detail.cancelName).toBeUndefined();
    });
});
