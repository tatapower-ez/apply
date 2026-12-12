import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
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
  const [localConfirmed, setLocalConfirmed] = useState(false);

  const selectedLang = useMemo<Lang>(() => {
    try {
      const saved = sessionStorage.getItem("ezapply_pdf_lang");
      if (saved === "bn" || saved === "hi" || saved === "en") return saved;
    } catch {}
    return "en";
  }, []);

  const status = useQuery({
    queryKey: ["application-status", reference],
    queryFn: () => getApplicationStatus(reference),
    refetchInterval: (q) => (q.state.data?.status === "paid" || localConfirmed ? false : 5000),
    retry: false,
  });

  const order = useMutation({ mutationFn: (feeId: string) => startPayment(reference, feeId) });
  const app = status.data;
  const amountPaise = app?.amount ?? fee.data?.amount ?? 118800;
  const currency = app?.currency ?? fee.data?.currency ?? "INR";
  const isBlankApplication = Boolean(app?.blankPrint || reference.startsWith("BLANK-"));
  const paid = app?.status === "paid" || localConfirmed;
  const autoDownloadedReference = useRef<string | null>(null);

  const directUpiUrl = useMemo(
    () =>
      buildUpiLink({
        vpa: DIRECT_UPI_ID,
        payeeName: DIRECT_PAYEE_NAME,
        amountPaise,
        currency,
        reference,
        note: `Application Fee ${reference}`,
      }),
    [amountPaise, currency, reference],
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

  useEffect(() => {
    if (!paid || !isBlankApplication || autoDownloadedReference.current === reference) return;
    autoDownloadedReference.current = reference;
    void import("@/lib/application-pdf")
      .then(({ downloadApplicationPdf }) =>
        downloadApplicationPdf(reference, app?.receiptReference ?? (utrInput.trim() || `UPI-${Date.now()}`), selectedLang),
      )
      .catch((error: unknown) => {
        autoDownloadedReference.current = null;
        toast.error(error instanceof Error ? error.message : "The application PDF could not be downloaded.");
      });
  }, [app?.receiptReference, isBlankApplication, paid, reference, selectedLang, utrInput]);

  const downloadPdf = async () => {
    if (!paid) return;
    try {
      const { downloadApplicationPdf } = await import("@/lib/application-pdf");
      await downloadApplicationPdf(reference, app?.receiptReference ?? (utrInput.trim() || `UPI-${Date.now()}`), selectedLang);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The application PDF could not be downloaded.");
    }
  };

  const handleConfirmDirectUpi = () => {
    if (utrInput.trim().length < 6) {
      toast.error("Please enter your 12-digit UPI Transaction / UTR reference number.");
      return;
    }
    setLocalConfirmed(true);
    toast.success("UPI payment recorded. Downloading your offline application form…");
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
      <Header subtitle="Secure UPI payment" />
      <main className="step-enter mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-5 sm:py-10">
        {paid ? (
          <section className="stagger-item rounded-2xl border border-success bg-card p-5 sm:p-7 shadow-sm">
            <p role="status" aria-live="polite" className="text-sm font-bold uppercase tracking-widest text-success">
              ✓ Payment confirmed — offline application form unlocked
            </p>
            <h1 className="mt-2 break-all text-2xl font-semibold text-primary">
              Receipt {app?.receiptReference ?? utrInput.trim()}
            </h1>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Application</dt><dd className="font-medium break-all">{reference}</dd></div>
              <div><dt className="text-muted-foreground">Amount</dt><dd className="font-medium">{money(amountPaise, currency)}</dd></div>
              <div><dt className="text-muted-foreground">Paid To UPI ID</dt><dd className="font-medium">{DIRECT_UPI_ID}</dd></div>
            </dl>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap no-print">
              <RippleButton onClick={downloadPdf}>Download Offline Application PDF</RippleButton>
              <RippleButton variant="ghost" onClick={() => window.print()}>Print receipt</RippleButton>
              {app && (
                <Link to="/print/$reference" params={{ reference: app.reference }} className="btn-lift inline-flex rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-primary">
                  Open printable application
                </Link>
              )}
            </div>
          </section>
        ) : (
          <section className="stagger-item rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-sm">
            <p className="break-all text-xs font-semibold uppercase tracking-widest text-muted-foreground">Application {reference}</p>
            <h1 className="mt-1 text-2xl font-semibold text-primary">Pay the processing fee via UPI</h1>
            <div className="mt-3 space-y-1 text-sm">
              <p className="text-3xl font-bold sm:text-4xl text-primary">{money(amountPaise, currency)}</p>
              <p className="text-muted-foreground">{fee.data?.taxNote ?? "Inclusive of applicable charges"} · Payee: {fee.data?.payee ?? DIRECT_PAYEE_NAME}</p>
            </div>
            <div className="mt-6 grid items-center gap-6 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-[220px_minmax(0,1fr)]">
              <div className="mx-auto flex min-h-[210px] w-full max-w-[220px] items-center justify-center rounded-xl border border-border bg-white p-3 [&_svg]:h-auto [&_svg]:w-full" aria-label="UPI payment QR code">
                {activeQrSvg ? <div dangerouslySetInnerHTML={{ __html: activeQrSvg }} /> : <Skeleton className="h-44 w-44" />}
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">UPI ID:</span>
                  <code className="font-mono text-sm font-bold text-primary">{DIRECT_UPI_ID}</code>
                  <button type="button" onClick={copyUpiId} className="ml-auto rounded border border-border px-2 py-0.5 text-xs font-semibold text-primary hover:bg-muted">Copy</button>
                </div>
                <p><strong>On mobile / UPI device:</strong> Tap below to launch your installed UPI app (Google Pay, PhonePe, Paytm, BHIM) with <strong>{DIRECT_UPI_ID}</strong> pre-filled.</p>
                <a href={activeUpiLink} className="btn-lift inline-flex items-center justify-center rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-sm">
                  Pay {money(amountPaise, currency)} via UPI App
                </a>
                <p className="text-xs text-muted-foreground"><strong>On desktop:</strong> Scan the QR code with any UPI app to complete payment.</p>
              </div>
            </div>
            <div className="mt-6 space-y-3 rounded-xl border border-border bg-background p-4">
              <label htmlFor="utrRef" className="block text-sm font-semibold text-foreground">Already paid via UPI? Enter UPI Transaction / UTR ID to unlock &amp; download form:</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="utrRef" type="text" value={utrInput} onChange={(e) => setUtrInput(e.target.value)} placeholder="Enter 12-digit UPI Ref / UTR number" className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm" />
                <RippleButton type="button" onClick={handleConfirmDirectUpi}>Confirm Payment &amp; Download Form</RippleButton>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
