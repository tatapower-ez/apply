import { describe, expect, it } from "vitest";
import { pages } from "@/components/ev/schema";
import { t } from "@/components/ev/i18n";
import { createApplicationPdf } from "@/lib/application-pdf";

const TEST_LOGO_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==";

describe("printable application PDF", () => {
  it("includes every form section in a multipage PDF", () => {
    const pdf = createApplicationPdf("EVTESTREFERENCE123", "RCPT-TESTREFERENCE123", TEST_LOGO_PNG);
    const content = pdf.output();

    expect(content.startsWith("%PDF-")).toBe(true);
    expect(pdf.getNumberOfPages()).toBeGreaterThan(1);
    for (const section of pages.flat()) {
      expect(content).toContain(t(section.title, "en"));
    }
    expect(content).toContain("Signature of applicant");
    expect(content).toContain("Page 1 of");
    expect(content).toContain("/Subtype /Image");
    expect(content).toContain("/ca 0.25");
  });
});
