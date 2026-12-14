import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { money, useFee } from "@/components/ev/useFee";
import {
  getApplicationStatus,
  startPayment,
  submitPaymentUtr,
  uploadPaymentScreenshot,
} from "@/lib/api";

export const Route = createFileRoute("/pay/$reference")({
  head: () => ({
    meta: [
      { title: "Pay application fee | EV Infrastructure" },
      { name: "description", content: "Pay your EV charging station application fee by UPI." },
      { property: "og:title", content: "Pay application fee" },
      {
        property: "og:description",
        content: "Pay your EV charging station application fee by UPI.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PayPage,
});

function PayPage() {
  const { reference } = Route.useParams();
  const qc = useQueryClient();
  const fee = useFee();
  const status = useQuery({
    queryKey: ["application-status", reference],
    queryFn: () => getApplicationStatus(reference),
    refetchInterval: (q) => (q.state.data?.status === "paid" ? false : 5000),
    retry: false,
  });
  const order = useMutation({ mutationFn: (feeId: string) => startPayment(reference, feeId) });
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    type: string;
    dataUrl: string;
  } | null>(null);
  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error("Please select a payment screenshot image first.");
      return uploadPaymentScreenshot(
        reference,
        selectedFile.name,
        selectedFile.type,
        selectedFile.dataUrl,
      );
    },
    onSuccess: () => {
      toast.success("Payment screenshot uploaded and saved successfully.");
      setSelectedFile(null);
      void qc.invalidateQueries({ queryKey: ["application-status", reference] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Screenshot upload failed.");
    },
  });
  const app = status.data;
  const paid = app?.status === "paid";
  const autoDownloadedReference = useRef<string | null>(null);
  const playedSoundReference = useRef<string | null>(null);
  const [pdfCompleted, setPdfCompleted] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [applicantEmailInput, setApplicantEmailInput] = useState("");
  const [utrSubmitted, setUtrSubmitted] = useState(false);

  useEffect(() => {
    if (!app?.reference) return;
    try {
      if (window.localStorage.getItem(`ezapply_pdf_once_${app.reference}`) === "1") {
        setPdfCompleted(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [app?.reference]);

  const utrMutation = useMutation({
    mutationFn: async () => {
      const cleanUtr = utrInput.trim();
      const cleanEmail = applicantEmailInput.trim();
      if (!cleanUtr || cleanUtr.length < 6) {
        throw new Error("Please enter a valid 12-digit UPI UTR / Reference number.");
      }
      if (!cleanEmail || !cleanEmail.includes("@")) {
        throw new Error("Please enter a valid email address.");
      }
      return submitPaymentUtr(reference, cleanUtr, cleanEmail, app?.amount ?? 0);
    },
    onSuccess: () => {
      setUtrSubmitted(true);
      toast.success("UTR & Email submitted for admin approval.");
      void qc.invalidateQueries({ queryKey: ["application-status", reference] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to submit UTR & email.");
    },
  });

  useEffect(() => {
    if (paid) document.body.dataset["printAllowed"] = "true";
    return () => {
      delete document.body.dataset["printAllowed"];
    };
  }, [paid]);

  useEffect(() => {
    if (!paid || !app?.reference || playedSoundReference.current === app.reference) return;
    playedSoundReference.current = app.reference;
    const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
    const audio = new Audio(`${base}/message-alert.mp3`);
    audio.volume = 0.85;
    void audio.play().catch(() => {});
  }, [app?.reference, paid]);

  useEffect(() => {
    if (!paid || !app?.reference || autoDownloadedReference.current === app.reference) return;
    const storageKey = `ezapply_pdf_once_${app.reference}`;
    try {
      if (window.localStorage.getItem(storageKey) === "1") {
        autoDownloadedReference.current = app.reference;
        setPdfCompleted(true);
        return;
      }
    } catch {
      // Ignore storage errors
    }
    autoDownloadedReference.current = app.reference;
    const timer = window.setTimeout(() => {
      const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
      void fetch(`${base}/com/api/payments/pdf-downloaded`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: app.reference }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || data?.alreadyDownloaded) {
            try {
              window.localStorage.setItem(storageKey, "1");
            } catch {
              // Ignore storage errors
            }
            setPdfCompleted(true);
            return;
          }
          const { downloadApplicationPdf } = await import("@/lib/application-pdf");
          await downloadApplicationPdf(app.reference, app.receiptReference, "en", app.formData);
          try {
            window.localStorage.setItem(storageKey, "1");
          } catch {
            // Ignore storage errors
          }
          setPdfCompleted(true);
          toast.success(
            `EVCI-01-application-${app.reference}.pdf downloaded (1/1) & confirmation email dispatched.`,
          );
        })
        .catch((error: unknown) => {
          autoDownloadedReference.current = null;
          toast.error(
            error instanceof Error ? error.message : "The application PDF could not be downloaded.",
          );
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [app?.formData, app?.receiptReference, app?.reference, paid]);

  const downloadPdf = async () => {
    if (!app || !paid) return;
    const storageKey = `ezapply_pdf_once_${app.reference}`;
    try {
      if (pdfCompleted || window.localStorage.getItem(storageKey) === "1") {
        setPdfCompleted(true);
        toast.info("PDF download and confirmation email have already been completed once for this IP.");
        return;
      }
      const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
      const res = await fetch(`${base}/com/api/payments/pdf-downloaded`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: app.reference }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.alreadyDownloaded) {
        try {
          window.localStorage.setItem(storageKey, "1");
        } catch {
          // Ignore storage errors
        }
        setPdfCompleted(true);
        toast.info("PDF download and confirmation email are allowed only once per IP.");
        return;
      }
      const { downloadApplicationPdf } = await import("@/lib/application-pdf");
      await downloadApplicationPdf(app.reference, app.receiptReference, "en", app.formData);
      try {
        window.localStorage.setItem(storageKey, "1");
      } catch {
        // Ignore storage errors
      }
      setPdfCompleted(true);
      toast.success(
        `EVCI-01-application-${app.reference}.pdf downloaded (1/1) & confirmation email dispatched.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The application PDF could not be downloaded.",
      );
    }
  };

  const o = order.data && "checkoutUrl" in order.data ? order.data : null;
  const orderError =
    order.data && "error" in order.data
      ? order.data.error
      : order.isError
        ? "Payment could not be started. Please try again."
        : null;
  const backendDown = fee.isError || status.isError;

  return (
    <div className="min-h-screen font-sans">
      <Header subtitle="Secure UPI payment" />
      <main className="step-enter mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-5 sm:py-10">
        {status.isPending ? (
          <div
            className="space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-7"
            data-testid="pay-skeleton"
          >
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-12 w-40" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : !app ? (
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-7">
            <p className="font-semibold">
              {backendDown
                ? "The payment service is unavailable right now."
                : "We couldn't find this application."}
            </p>
            <Link to="/" className="mt-3 inline-block text-sm font-semibold text-primary underline">
              Back to the application
            </Link>
          </div>
        ) : paid ? (
          <section className="stagger-item rounded-2xl border border-success bg-card p-5 sm:p-7 shadow-sm">
            <style>{`
              @keyframes ezThinOrbit {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
              @keyframes ezSignPop3D {
                0% { transform: perspective(420px) scale(0.35) rotateY(-38deg); opacity: 0; }
                65% { transform: perspective(420px) scale(1.1) rotateY(10deg); opacity: 1; }
                100% { transform: perspective(420px) scale(1) rotateY(0deg); opacity: 1; }
              }
              @keyframes ezStarTwinkle {
                0%, 100% { transform: scale(0.75) rotate(0deg); opacity: 0.55; }
                50% { transform: scale(1.28) rotate(25deg); opacity: 1; }
              }
            `}</style>
            <div className="flex flex-wrap items-center gap-4" role="status" aria-live="polite">
              <div
                aria-hidden="true"
                className="relative flex h-20 w-20 shrink-0 items-center justify-center"
                style={{ perspective: "560px" }}
              >
                {/* Green, yellow, and blue twinkling stars around the perimeter */}
                <span
                  className="pointer-events-none absolute -top-0.5 left-1.5 text-sm font-bold text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.9)]"
                  style={{ animation: "ezStarTwinkle 2.1s ease-in-out infinite" }}
                >
                  ✦
                </span>
                <span
                  className="pointer-events-none absolute -top-1 right-1 text-base font-bold text-amber-300 drop-shadow-[0_0_7px_rgba(252,211,77,0.95)]"
                  style={{ animation: "ezStarTwinkle 1.8s ease-in-out 0.35s infinite" }}
                >
                  ★
                </span>
                <span
                  className="pointer-events-none absolute top-1/2 -right-1.5 -translate-y-1/2 text-xs font-bold text-sky-400 drop-shadow-[0_0_6px_rgba(56,189,248,0.9)]"
                  style={{ animation: "ezStarTwinkle 2.3s ease-in-out 0.6s infinite" }}
                >
                  ✦
                </span>
                <span
                  className="pointer-events-none absolute -bottom-0.5 right-2 text-sm font-bold text-emerald-400 drop-shadow-[0_0_6px_rgba(16,185,129,0.9)]"
                  style={{ animation: "ezStarTwinkle 2.0s ease-in-out 0.8s infinite" }}
                >
                  ✦
                </span>
                <span
                  className="pointer-events-none absolute -bottom-1 left-2 text-xs font-bold text-sky-400 drop-shadow-[0_0_6px_rgba(56,189,248,0.9)]"
                  style={{ animation: "ezStarTwinkle 2.2s ease-in-out 1.05s infinite" }}
                >
                  ★
                </span>
                <span
                  className="pointer-events-none absolute top-1/2 -left-1.5 -translate-y-1/2 text-xs font-bold text-amber-300 drop-shadow-[0_0_6px_rgba(252,211,77,0.9)]"
                  style={{ animation: "ezStarTwinkle 1.9s ease-in-out 0.5s infinite" }}
                >
                  ✦
                </span>

                {/* Thin rotating circular line */}
                <span
                  className="absolute inset-1 rounded-full border border-transparent border-t-emerald-400 border-r-amber-300 border-b-sky-400"
                  style={{ animation: "ezThinOrbit 2.4s linear infinite" }}
                />

                {/* 3D popping checkmark sign emerging from the center */}
                <span
                  className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-teal-500 to-sky-600 text-white shadow-[0_10px_22px_rgba(16,185,129,0.42),inset_0_2px_4px_rgba(255,255,255,0.75)] ring-1 ring-white/40"
                  style={{ animation: "ezSignPop3D 0.65s cubic-bezier(0.22, 1, 0.36, 1) both" }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-6 w-6 drop-shadow-[0_2px_3px_rgba(0,0,0,0.3)]"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </span>
              </div>
              <img
                src="https://tatapower-ez.github.io/apply/email-image.svg"
                alt="Application confirmation badge"
                className="h-12 w-12 shrink-0 rounded-full border border-emerald-500/30 bg-white p-1 shadow-sm"
              />
              <p className="text-sm font-bold uppercase tracking-widest text-success">
                Payment confirmed — your application has been received successfully
              </p>
            </div>
            <h1 className="mt-2 break-all text-2xl font-semibold text-primary">
              Receipt {app.receiptReference}
            </h1>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Application</dt>
                <dd className="font-medium break-all">{app.reference}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Amount</dt>
                <dd className="font-medium">{money(app.amount, app.currency)}</dd>
              </div>
              {app.applicantName && (
                <div>
                  <dt className="text-muted-foreground">Applicant</dt>
                  <dd className="font-medium">{app.applicantName}</dd>
                </div>
              )}
              {app.paidAt && (
                <div>
                  <dt className="text-muted-foreground">Paid on</dt>
                  <dd className="font-medium">{new Date(app.paidAt).toLocaleString("en-IN")}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap no-print">
              <RippleButton onClick={() => window.print()}>Print receipt</RippleButton>
              <RippleButton disabled={pdfCompleted} onClick={downloadPdf}>
                {pdfCompleted
                  ? "PDF Downloaded & Email Sent (1/1)"
                  : "Download application PDF"}
              </RippleButton>
              <Link
                to="/print/$reference"
                params={{ reference: app.reference }}
                className="btn-lift inline-flex rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-primary"
              >
                Open printable application
              </Link>
            </div>
            {app.blankPrint && (
              <p className="mt-3 text-xs text-muted-foreground">
                Your blank application PDF downloads automatically after payment confirmation. If
                the download is blocked, use the button above.
              </p>
            )}
          </section>
        ) : (
          <section className="stagger-item rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-sm">
            <p className="break-all text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Application {app.reference}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-primary">Pay the processing fee</h1>
            {fee.isPending ? (
              <Skeleton className="mt-4 h-12 w-40" />
            ) : fee.data ? (
              <div className="mt-3 space-y-1 text-sm">
                <p className="text-3xl font-bold sm:text-4xl text-primary">
                  {money(app.amount, app.currency)}
                </p>
                <p className="text-muted-foreground">
                  {fee.data.taxNote} · Payee: {fee.data.payee}
                </p>
                <p className="text-muted-foreground">Refunds: {fee.data.refundPolicy}</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-destructive">
                The fee can't be loaded right now, so payment is unavailable.
              </p>
            )}

            {!o ? (
              <RippleButton
                className="mt-6"
                disabled={!fee.data || order.isPending}
                onClick={() => fee.data && order.mutate(fee.data.feeId)}
              >
                {order.isPending
                  ? "Preparing payment…"
                  : `Pay ${money(app.amount, app.currency)} with UPI`}
              </RippleButton>
            ) : (
              <div className="mt-6 grid items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
                <div
                  className="stagger-item mx-auto w-full max-w-[220px] rounded-xl border border-border bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
                  aria-label="UPI payment QR code"
                  dangerouslySetInnerHTML={{ __html: o.qrSvg ?? "" }}
                />
                <div className="stagger-item space-y-3 text-sm [animation-delay:120ms]">
                  <p>
                    <strong>On your phone:</strong> tap the button to open Google Pay, PhonePe,
                    Paytm or any UPI app with the amount already filled in.
                  </p>
                  <a
                    href={o.checkoutUrl}
                    className="btn-lift inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground"
                  >
                    Open UPI app
                  </a>
                  <p>
                    <strong>On a computer:</strong> scan the QR code with any UPI app.
                  </p>
                </div>
              </div>
            )}

            <div
              role="status"
              aria-live="polite"
              className="mt-6 flex items-start gap-2 rounded-lg bg-muted p-3 text-sm"
            >
              <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand-2" />
              <span>
                <strong>Waiting for payment confirmation…</strong> This page updates when your
                payment is confirmed.
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                utrMutation.mutate();
              }}
              className="mt-6 space-y-3 rounded-xl border border-border bg-background/60 p-4"
            >
              <h2 className="text-sm font-semibold text-primary">
                Submit UPI UTR &amp; Email for Verification
              </h2>
              <p className="text-xs text-muted-foreground">
                Enter your 12-digit UPI UTR / Transaction Reference and email address. Once the
                administrator approves your payment, an automatic confirmation email will be sent
                and your PDF will download automatically.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="12-digit UPI UTR / Reference No."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
                <input
                  type="email"
                  required
                  value={applicantEmailInput}
                  onChange={(e) => setApplicantEmailInput(e.target.value)}
                  placeholder="Your email for approval receipt"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <RippleButton type="submit" disabled={utrMutation.isPending}>
                  {utrMutation.isPending ? "Submitting…" : "Submit UTR & Email"}
                </RippleButton>
                {utrSubmitted && (
                  <span className="text-xs font-semibold text-success">
                    ✓ Submitted! Confirmation email &amp; PDF will unlock after admin approval.
                  </span>
                )}
              </div>
            </form>

            <div className="mt-6 space-y-3 rounded-xl border border-border bg-background/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-primary">Upload payment screenshot</h2>
                {app.hasScreenshot && (
                  <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                    ✓ Screenshot uploaded
                    {app.screenshotUploadedAt
                      ? ` (${new Date(app.screenshotUploadedAt).toLocaleString("en-IN")})`
                      : ""}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                After completing UPI payment, upload a clear screenshot (PNG, JPG, or WEBP, max 5
                MB) so the administrator can verify and approve your application.
              </p>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) {
                    setSelectedFile(null);
                    return;
                  }
                  if (file.size > 5 * 1024 * 1024) {
                    toast.error("Screenshot size must be 5 MB or smaller.");
                    e.target.value = "";
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setSelectedFile({
                        name: file.name,
                        type: file.type || "image/png",
                        dataUrl: reader.result,
                      });
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                className="block w-full text-xs text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-3 file:py-2 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90"
              />
              {selectedFile && (
                <div className="space-y-2 pt-1">
                  <img
                    src={selectedFile.dataUrl}
                    alt="Selected payment screenshot preview"
                    className="max-h-48 rounded-lg border border-border object-contain"
                  />
                  <RippleButton
                    type="button"
                    disabled={uploadMutation.isPending}
                    onClick={() => uploadMutation.mutate()}
                  >
                    {uploadMutation.isPending ? "Uploading screenshot…" : "Submit screenshot"}
                  </RippleButton>
                </div>
              )}
            </div>

            {orderError && <p className="mt-3 text-sm text-destructive">{orderError}</p>}
            <p className="mt-6 text-xs text-muted-foreground">
              Your payment is marked as paid only after the backend receives confirmation. Printing
              unlocks after confirmation.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}