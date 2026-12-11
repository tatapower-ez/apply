// Pure helpers shared by server code and tests.
export type UpiParams = { vpa: string; payeeName: string; amountPaise: number; currency: string; reference: string; note: string };

export function formatAmount(amountPaise: number): string {
  return (amountPaise / 100).toFixed(2);
}

export function buildUpiLink(p: UpiParams): string {
  const q = new URLSearchParams({
    pa: p.vpa,
    pn: p.payeeName,
    am: formatAmount(p.amountPaise),
    cu: p.currency,
    tn: p.note.slice(0, 80),
    tr: p.reference,
  });
  return `upi://pay?${q.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}

export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifySignature(secret: string, rawBody: string, signature: string | null): Promise<boolean> {
  if (!secret || !signature) return false;
  return safeEqual(await hmacSha256Hex(secret, rawBody), signature.trim().toLowerCase());
}

// A payment counts only when it is captured and matches the expected fee exactly.
export function paymentMatchesFee(entity: { amount?: unknown; currency?: unknown; status?: unknown }, amountPaise: number, currency: string): boolean {
  return entity.amount === amountPaise && entity.currency === currency && entity.status === "captured";
}
