import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { type Lang } from "@/components/ev/i18n";
import { money, useFee } from "@/components/ev/useFee";
import { getApplicationStatus, startPayment } from "@/lib/api";
import { buildUpiLink } from "@/lib/upi";

const DIRECT_UPI_ID = "goldennomita@okicici";
const DIRECT_PAYEE_NAME = "TataPower EZ Apply";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://powerez.in/com").replace(/\/$/, "");

export const Route = createFileRoute("/pay/$reference")({
  head: () => ({
    meta: [
      { title: "Pay application fee | EV Infrastructure" },
      { name: "description", content: "Pay your EV charging station application fee by UPI." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PayPage,
});

function PayPage() {
  const { reference } = Route.useParams();
  const fee = useFee();
  const [directQrSvg, setDirectQrSvg] = useState("");
  const [utrInput, setUtrInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [pendingApproval, setPendingApproval] = useState(false);
  const [trackedRef, setTrackedRef] = useState(reference);
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [pdfLang, setPdfLang] = useState<Lang>(() => {
    try {
      const saved = sessionStorage.getItem("ezapply_pdf_lang");
      if (saved === "bn" || saved === "hi" || saved === "en") return saved;
    } catch {}
    return "en";
  });

  const status = useQuery({
    queryKey: ["application-status", trackedRef],
    queryFn: () => getApplicationStatus(trackedRef),
    refetchInterval: (q) => (q.state.data?.status === "paid" ? false : 5000),
    retry: false,
  });

  const order = useMutation({ mutationFn: (feeId: string) => startPayment(reference, feeId) });
  const app = status.data;
  const amountRupees = app?.amount ?? fee.data?.amount ?? 1188;
  const currency = app?.currency ?? fee.data?.currency ?? "INR";
  const paid = app?.status === "paid";

  const directUpiUrl = useMemo(
    () =>
      buildUpiLink({
        vpa: DIRECT_UPI_ID,
        payeeName: DIRECT_PAYEE_NAME,
        amountPaise: Math.round(amountRupees * 100),
        currency,
        reference,
        note: `Application Fee ${reference}`,
      }),
    [amountRupees, currency, reference],
  );

  useEffect(() => {
    let active = true;
    QRCode.toString(directUpiUrl, { type: "svg", margin: 1, width: 220 })
      .then((svg) => { if (active) setDirectQrSvg(svg); })
      .catch(() => {});
    return () => { active = false; };
  }, [directUpiUrl]);

  useEffect(() => {
    if (fee.data && !order.data && !order.isPending && !order.isError) {
      order.mutate(fee.data.feeId);
    }
  }, [fee.data]);

  useEffect(() => {
    if (paid) document.body.dataset["printAllowed"] = "true";
    return () => { delete document.body.dataset["printAllowed"]; };
  }, [paid]);

  const downloadPdf = async (langToUse: Lang = pdfLang) => {
    if (!paid) return;
    try {
      const { downloadApplicationPdf } = await import("@/lib/application-pdf");
      await downloadApplicationPdf(
        reference,
        app?.receiptReference ?? (utrInput.trim() || `UPI-${Date.now()}`),
        langToUse,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The application PDF could not be downloaded.");
    }
  };

  const handleSubmitUtrForApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    const utr = utrInput.trim();
    const email = emailInput.trim();
    if (utr.length < 6) {
      toast.error("Please enter a valid 12-digit UPI Transaction / UTR ID.");
      return;
    }
    if (!email || !email.includes("@")) {
      toast.error("Please enter a valid email address for approval confirmation.");
      return;
    }

    setSubmittingUtr(true);
    try {
      const resp = await fetch(`${API_BASE}/api/payments/utr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: trackedRef,
          utr,
          email,
          amount: amountRupees,
          currency,
          upiId: DIRECT_UPI_ID,
          lang: pdfLang,
          status: "pending_admin_approval",
        }),
      }).catch(() => null);
      const data = resp && resp.ok ? await resp.json().catch(() => null) : null;
      if (data?.reference) {
        setTrackedRef(data.reference);
      }

      try {
        localStorage.setItem(
          `ezapply_utr_${reference}`,
          JSON.stringify({ reference, utr, email, amount: amountRupees, status: "pending", submittedAt: new Date().toISOString() }),
        );
      } catch {}

      setPendingApproval(true);
      toast.success("UTR & Email submitted! Awaiting Admin Approval before PDF unlock.");
    } finally {
      setSubmittingUtr(false);
    }
  };

  const copyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(DIRECT_UPI_ID);
      toast.success(`Copied ${DIRECT_UPI_ID}`);
    } catch {
      toast.info(`UPI ID: ${DIRECT_UPI_ID}`);
    }
  };

  const o = order.data && "checkoutUrl" in order.data ? order.data : null;
  const activeUpiLink = o?.checkoutUrl || directUpiUrl;
  const activeQrSvg = o?.qrSvg || directQrSvg;

  return (
    <div className="min-h-screen font-sans">
      <style>{`
        @keyframes approval3dSpin {
          0% { transform: perspective(600px) rotateY(-90deg) scale(0.6); opacity: 0; }
          60% { transform: perspective(600px) rotateY(15deg) scale(1.08); opacity: 1; }
          100% { transform: perspective(600px) rotateY(0deg) scale(1); opacity: 1; }
        }
        @keyframes approvalFloat {
          0%, 100% { transform: perspective(600px) rotateY(-6deg) translateY(0px); }
          50% { transform: perspective(600px) rotateY(6deg) translateY(-4px); }
        }
        .badge-3d-approval {
          animation: approval3dSpin 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards, approvalFloat 3s ease-in-out 0.8s infinite;
          box-shadow: 0 12px 28px -6px rgba(22, 163, 74, 0.45), inset 0 1px 0 rgba(255,255,255,0.4);
        }
      `}</style>

      <Header subtitle="Secure UPI payment" />
      <main className="step-enter mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-5 sm:py-10">
        {paid ? (
          <section className="stagger-item rounded-2xl border-2 border-green-600 bg-card p-5 sm:p-7 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div
                role="status"
                aria-live="polite"
                className="badge-3d-approval inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-green-600 to-emerald-500 px-5 py-2.5 text-base font-extrabold tracking-wide text-white"
              >
                <span className="text-xl">✔</span>
                <span>Approval</span>
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-green-700">
                Admin Verified · Receipt {app?.receiptReference}
              </span>
            </div>

            <h1 className="mt-4 break-all text-2xl font-semibold text-primary">
              Application Approved &amp; Form Unlocked
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Confirmation email (<code>application-received-email.html</code>) has been dispatched to your registered email address.
            </p>

            <dl className="mt-4 grid gap-2 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Application Reference</dt><dd className="font-medium break-all">{reference}</dd></div>
              <div><dt className="text-muted-foreground">Amount Paid</dt><dd className="font-medium">{money(amountRupees, currency)}</dd></div>
              <div><dt className="text-muted-foreground">Paid To UPI ID</dt><dd className="font-medium">{DIRECT_UPI_ID}</dd></div>
              <div><dt className="text-muted-foreground">Receipt Reference</dt><dd className="font-medium">{app?.receiptReference ?? "-"}</dd></div>
            </dl>

            <div className="mt-6 space-y-3 rounded-xl border border-border bg-background p-4 no-print">
              <label htmlFor="approved-pdf-lang" className="block text-sm font-semibold text-foreground">
                Select Language &amp; Download Official Application Form (EVCI-01):
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  id="approved-pdf-lang"
                  value={pdfLang}
                  onChange={(e) => setPdfLang(e.target.value as Lang)}
                  className="rounded-lg border border-input bg-background px-3 py-2.5 text-sm font-medium"
                >
                  <option value="en">English (EVCI-01)</option>
                  <option value="bn">বাংলা (EVCI-01)</option>
                  <option value="hi">हिन्दी (EVCI-01)</option>
                </select>
                <RippleButton onClick={() => downloadPdf(pdfLang)}>
                  Download EVCI-01 PDF ({pdfLang.toUpperCase()})
                </RippleButton>
                <RippleButton variant="ghost" onClick={() => window.print()}>
                  Print Receipt
                </RippleButton>
                {app && (
                  <Link
                    to="/print/$reference"
                    params={{ reference: app.reference }}
                    className="btn-lift inline-flex rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-primary"
                  >
                    Open Printable Form
                  </Link>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section className="stagger-item rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-sm">
            <p className="break-all text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Application {reference}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-primary">Pay the processing fee via UPI</h1>

            <div className="mt-3 space-y-1 text-sm">
              <p className="text-3xl font-bold sm:text-4xl text-primary">
                {money(amountRupees, currency)}
              </p>
              <p className="text-muted-foreground">
                {fee.data?.taxNote ?? "Inclusive of applicable charges"} · Payee:{" "}
                {fee.data?.payee ?? DIRECT_PAYEE_NAME}
              </p>
            </div>

            <div className="mt-6 grid items-center gap-6 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-[220px_minmax(0,1fr)]">
              <div
                className="mx-auto flex min-h-[210px] w-full max-w-[220px] items-center justify-center rounded-xl border border-border bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
                aria-label="UPI payment QR code"
              >
                {activeQrSvg ? (
                  <div dangerouslySetInnerHTML={{ __html: activeQrSvg }} />
                ) : (
                  <Skeleton className="h-44 w-44" />
                )}
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">UPI ID:</span>
                  <code className="font-mono text-sm font-bold text-primary">{DIRECT_UPI_ID}</code>
                  <button
                    type="button"
                    onClick={copyUpiId}
                    className="ml-auto rounded border border-border px-2 py-0.5 text-xs font-semibold text-primary hover:bg-muted"
                  >
                    Copy
                  </button>
                </div>

                <p>
                  <strong>On mobile / UPI device:</strong> Tap below to launch your installed UPI app
                  (Google Pay, PhonePe, Paytm, BHIM) with <strong>{DIRECT_UPI_ID}</strong> and{" "}
                  <strong>{money(amountRupees, currency)}</strong> pre-filled.
                </p>

                <a
                  href={activeUpiLink}
                  className="btn-lift inline-flex items-center justify-center rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-sm"
                >
                  Pay {money(amountRupees, currency)} via UPI App
                </a>

                <p className="text-xs text-muted-foreground">
                  <strong>On desktop:</strong> Scan the QR code with any UPI app to complete payment.
                </p>
              </div>
            </div>

            {pendingApproval ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-6 space-y-2 rounded-xl border border-amber-400 bg-amber-50/70 p-4 text-sm text-amber-950"
              >
                <div className="flex items-center gap-2 font-bold text-amber-800">
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-amber-600" />
                  <span>Pending Admin Approval (অ্যাডমিন অনুমোদনের অপেক্ষায়)</span>
                </div>
                <p>
                  Your UTR (<strong>{utrInput}</strong>) and email (<strong>{emailInput}</strong>) have been submitted.
                  The PDF download will unlock automatically here as soon as the Admin approves your payment, and{" "}
                  <code>application-received-email.html</code> will be sent to your email.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitUtrForApproval} className="mt-6 space-y-3 rounded-xl border border-border bg-background p-4">
                <p className="text-sm font-semibold text-foreground">
                  After UPI payment, submit your UTR / Transaction ID &amp; Email for Admin Verification:
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="utrRef" className="mb-1 block text-xs font-semibold text-muted-foreground">
                      UPI Transaction / UTR ID *
                    </label>
                    <input
                      id="utrRef"
                      type="text"
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Enter 12-digit UPI Ref / UTR"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="applicantEmail" className="mb-1 block text-xs font-semibold text-muted-foreground">
                      Email Address (for confirmation &amp; PDF receipt) *
                    </label>
                    <input
                      id="applicantEmail"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <RippleButton type="submit" disabled={submittingUtr}>
                  {submittingUtr ? "Submitting for Approval…" : "Submit UTR & Email for Admin Approval"}
                </RippleButton>
              </form>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
