import { DrugDetailSchema, DrugSummarySchema } from "./types";
import * as z from "zod";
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
});
export const readDrugDetailInputSchema = z.object({
    id: z
        .string()
        .describe("The unique identifier (Item Sequence Number) of the drug"),
});

export const readDrugDetailOutputSchema = z.object({
    detail: DrugDetailSchema.describe("Drug detail information"),
});
