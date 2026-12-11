import { describe, expect, it } from "vitest";
import { buildUpiLink, hmacSha256Hex, paymentMatchesFee, verifySignature } from "@/lib/upi";

describe("UPI payment rules", () => {
  it("builds a UPI link with the server fee of ₹1,200 and the application reference", () => {
    const link = buildUpiLink({ vpa: "8999901796@pthdfc", payeeName: "EV Apps", amountPaise: 120000, currency: "INR", reference: "EVABC", note: "EV application EVABC" });
    const q = new URLSearchParams(link.replace("upi://pay?", ""));
    expect(link.startsWith("upi://pay?")).toBe(true);
    expect(q.get("pa")).toBe("8999901796@pthdfc");
    expect(q.get("am")).toBe("1200.00");
    expect(q.get("tr")).toBe("EVABC");
  });
  it("accepts only a correctly signed webhook", async () => {
    const body = '{"event":"payment.captured"}';
    const sig = await hmacSha256Hex("s3cret", body);
    expect(await verifySignature("s3cret", body, sig)).toBe(true);
    expect(await verifySignature("s3cret", body + " ", sig)).toBe(false);
    expect(await verifySignature("", body, sig)).toBe(false);
    expect(await verifySignature("s3cret", body, null)).toBe(false);
  });
  it("marks paid only for a captured payment of the exact fee", () => {
    expect(paymentMatchesFee({ amount: 120000, currency: "INR", status: "captured" }, 120000, "INR")).toBe(true);
    expect(paymentMatchesFee({ amount: 100, currency: "INR", status: "captured" }, 120000, "INR")).toBe(false);
    expect(paymentMatchesFee({ amount: 120000, currency: "INR", status: "failed" }, 120000, "INR")).toBe(false);
  });
});
