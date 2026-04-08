import { describe, it, expect } from "vitest";
import { xmlToMarkdown } from "../src/xmltools";

// Import XML files as raw strings
import aXml from "./markdowntestdata/a.xml?raw";
import bXml from "./markdowntestdata/b.xml?raw";

describe("xmlToMarkdown", () => {
    it("should convert a.xml (사용상의주의사항) to markdown", () => {
        const markdown = xmlToMarkdown(aXml);
        console.log("=== a.xml markdown output ===");
        console.log(markdown);
        console.log("=== end ===");

        // Basic checks
        expect(markdown).toContain("# 1. 경고");
        expect(markdown).toContain("중대한 심혈관 사례");
        expect(markdown).not.toContain("<![CDATA[");
        expect(markdown).not.toContain("<PARAGRAPH");
    });

    it("should convert b.xml (용법용량) with tables to markdown", () => {
        const markdown = xmlToMarkdown(bXml);
        console.log("=== b.xml markdown output ===");
        console.log(markdown);
        console.log("=== end ===");

        // Basic checks
        expect(markdown).toContain("1일 1회 오전에 경구 투여한다");
        expect(markdown).not.toContain("<![CDATA[");
        expect(markdown).not.toContain("<tbody>");

        // Should have table converted to markdown table
        expect(markdown).toContain("|");
        expect(markdown).toContain("환자연령");
        expect(markdown).toContain("권장초기용량");
    });
});
