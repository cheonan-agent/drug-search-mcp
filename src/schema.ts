import * as z from "zod";

import { DrugDetailSchema, DrugSummarySchema } from "./types";

export const DISCLAIMER =
    "Notice: Drug information is from public MFDS (Korean Ministry of Food and Drug Safety) data for general reference only and is not medical advice. Consult a qualified doctor or pharmacist before making medication decisions.";

export const searchDrugsInputSchema = z.object({
    query: z.string().describe("The name of the drug to search for"),
    manufacturer: z
        .string()
        .optional()
        .describe("The name of the manufacturer"),
    ingredient: z.string().optional().describe("The active ingredient"),
    source: z
        .enum(["all", "permission_only"])
        .default("all")
        .describe(
            "The data source to search. 'all' tries EasyDrug first, then PermissionInfo. 'permission_only' searches only PermissionInfo."
        ),
});
export const searchDrugsOutputSchema = z.object({
    results: z.array(DrugSummarySchema).describe("List of drug search results"),
    disclaimer: z
        .string()
        .describe(
            "Notice that drug information is general reference only and not medical advice."
        ),
});
export const readDrugDetailInputSchema = z.object({
    id: z
        .string()
        .describe(
            "MFDS item sequence number (ITEM_SEQ) or product standard code (PRDLST_STDR_CODE)"
        ),
});

export const readDrugDetailOutputSchema = z.object({
    detail: DrugDetailSchema.describe("Drug detail information"),
    disclaimer: z
        .string()
        .describe(
            "Notice that drug information is general reference only and not medical advice."
        ),
});
