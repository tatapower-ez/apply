import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { money, useFee } from "@/components/ev/useFee";
import { getApplicationStatus, startPayment, uploadPaymentScreenshot } from "@/lib/api";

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
  const playedSoundRef = useRef<string | null>(null);

  useEffect(() => {
    if (!paid || !reference || playedSoundRef.current === reference) return;
    playedSoundRef.current = reference;
    const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
    const audio = new Audio(`${base}/message-alert.mp3`);
    audio.volume = 0.85;
    void audio.play().catch(() => {
      const unlock = () => {
        void audio.play().catch(() => {});
        window.removeEventListener("pointerdown", unlock);
      };
      window.addEventListener("pointerdown", unlock, { once: true });
    });
  }, [paid, reference]);
  const autoDownloadedReference = useRef<string | null>(null);

  useEffect(() => {
    if (paid) document.body.dataset["printAllowed"] = "true";
    return () => {
      delete document.body.dataset["printAllowed"];
    };
  }, [paid]);

  useEffect(() => {
    if (!paid || !app?.blankPrint || autoDownloadedReference.current === app.reference) return;
    autoDownloadedReference.current = app.reference;
    void import("@/lib/application-pdf")
      .then(({ downloadApplicationPdf }) =>
        downloadApplicationPdf(app.reference, app.receiptReference, "en", app.formData),
      )
      .catch((error: unknown) => {
        autoDownloadedReference.current = null;
        toast.error(
          error instanceof Error ? error.message : "The application PDF could not be downloaded.",
        );
      });
  }, [app?.blankPrint, app?.formData, app?.receiptReference, app?.reference, paid]);

  const downloadPdf = async () => {
    if (!app || !paid) return;
    try {
      const { downloadApplicationPdf } = await import("@/lib/application-pdf");
      await downloadApplicationPdf(app.reference, app.receiptReference, "en", app.formData);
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
            <p
              role="status"
              aria-live="polite"
              className="text-sm font-bold uppercase tracking-widest text-success"
            >
              ✓ Payment confirmed — your application has been received successfully
            </p>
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
              <RippleButton onClick={downloadPdf}>Download application PDF</RippleButton>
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

            <div className="mt-6 space-y-3 rounded-xl border border-border bg-background/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-primary">
                  Upload payment screenshot
                </h2>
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
                After completing UPI payment, upload a clear screenshot (PNG, JPG, or WEBP, max 5 MB)
                so the administrator can verify and approve your application.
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
