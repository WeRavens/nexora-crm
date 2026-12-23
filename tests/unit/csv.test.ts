import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/utils/csv";

describe("CSV serializer", () => {
  it("neutralizes spreadsheet formula injection", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(csvCell("-1+1")).toBe("'-1+1");
    expect(csvCell("@malicious")).toBe("'@malicious");
  });

  it("escapes commas, quotes, and newlines per RFC 4180", () => {
    expect(toCsv(["Name", "Note"], [["Acme, Inc.", 'Said "hi"']])).toBe('Name,Note\r\n"Acme, Inc.","Said ""hi"""\r\n');
  });
});
