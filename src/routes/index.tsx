import { Link } from "@tanstack/react-router";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { ApprovalsTable, FieldControl } from "@/components/ev/FieldControl";
import { pages, isTable, type Field } from "@/components/ev/schema";
import { t, type Lang } from "@/components/ev/i18n";
import { money, useFee } from "@/components/ev/useFee";
import { Skeleton } from "@/components/ui/skeleton";
import { startBlankApplication, submitApplication } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EV Charging Station Application | EV Infrastructure" },
      {
        name: "description",
        content:
          "Apply for an EV charging station construction and site development project, then pay the processing fee by UPI.",
      },
      { property: "og:title", content: "EV Charging Station Application" },
      {
        property: "og:description",
        content: "Apply for an EV charging station project and pay the processing fee by UPI.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ApplicationPage,
});

const STEP_NAMES = [
  "Applicant",
  "Site & power",
  "Technical & approvals",
  "Investment & documents",
  "Declaration",
  "Fee & submit",
];
type Values = Record<string, string | boolean>;

function requiredFields(step: number): Field[] {
  return (pages[step] ?? [])
    .flatMap((s) => s.items)
    .filter((i): i is Field => !isTable(i) && !!i.required);
}
const missing = (f: Field, v: Values) =>
  f.type === "checkbox" ? v[f.name] !== true : !String(v[f.name] ?? "").trim();

function ApplicationPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [pdfLang, setPdfLang] = useState<Lang>(lang);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [values, setValues] = useState<Values>({});
  const [showErrors, setShowErrors] = useState(false);
  const fee = useFee();
  const navigate = useNavigate();
  const blankMutation = useMutation({
    mutationFn: startBlankApplication,
    onSuccess: (r) => navigate({ to: "/pay/$reference", params: { reference: r.reference } }),
    onError: () => toast.error("We couldn't start your payment. Please try again."),
  });
  const total = STEP_NAMES.length;
  const set = (k: string, v: string | boolean) => setValues((p) => ({ ...p, [k]: v }));

  const mutation = useMutation({
    mutationFn: (fields: Values) => submitApplication(fields),
    onSuccess: (r) => {
      toast.success("Application saved. Opening secure payment…");
      navigate({ to: "/pay/$reference", params: { reference: r.reference } });
    },
    onError: () => toast.error("We couldn't save your application. Please try again."),
  });

  const go = (n: number) => {
    setStep(Math.max(0, Math.min(total - 1, n)));
    setShowErrors(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = () => {
    if (requiredFields(step).some((f) => missing(f, values))) {
      setShowErrors(true);
      toast.error("Please complete the required fields.");
      return;
    }
    setDone((d) => new Set(d).add(step));
    go(step + 1);
  };
  const onSubmit = () => {
    for (let s = 0; s < pages.length; s++) {
      if (requiredFields(s).some((f) => missing(f, values))) {
        go(s);
        setShowErrors(true);
        toast.error("Please complete the required fields.");
        return;
      }
    }
    mutation.mutate(values);
  };

  return (
    <div className="min-h-screen font-sans">
      <Header lang={lang} setLang={setLang} subtitle="Project & Site Application · EVCI-01" />
      <div className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur no-print">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
          <span className="shrink-0 text-xs font-semibold text-muted-foreground">
            Step {step + 1} of {total}
          </span>
          <div
            className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={total}
          >
            <div
              className="progress-shine h-full rounded-full bg-linear-to-r from-brand to-brand-2 transition-[width] duration-500"
              style={{ width: `${((step + 1) / total) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-5 sm:py-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Steps" className="no-print min-w-0 lg:sticky lg:top-20 lg:self-start">
          <ol className="flex gap-2 overflow-x-auto lg:flex-col">
            {STEP_NAMES.map((name, i) => (
              <li key={name} className="shrink-0">
                <button
                  type="button"
                  onClick={() => (i <= step || done.has(i - 1) ? go(i) : undefined)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-transform hover:translate-x-1",
                    i === step
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                      done.has(i)
                        ? "bg-success text-primary-foreground"
                        : i === step
                          ? "bg-white/20"
                          : "bg-muted",
                    )}
                  >
                    {done.has(i) ? "✓" : i + 1}
                  </span>
                  {name}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main key={step} className="step-enter min-w-0 space-y-6">
          {step === 0 && (
            <div className="stagger-item rounded-xl border border-border bg-accent/50 p-4 text-sm text-accent-foreground">
              Important: this is an independent project-intake application, not a government permit,
              DISCOM sanction, subsidy approval, franchise offer or guarantee of project approval.
            </div>
          )}
          {step < pages.length ? (
            (pages[step] ?? []).map((sec, si) => (
              <section
                key={sec.num}
                className="stagger-item rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7"
                style={{ animationDelay: `${si * 90}ms` }}
              >
                <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-primary">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-xs text-primary-foreground">
                    {sec.num}
                  </span>
                  {t(sec.title, lang)}
                </h2>
                {sec.notes.map((n, i) => (
                  <p key={i} className="mb-4 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                    {t(n, lang)}
                  </p>
                ))}
                {sec.num === "13" ? (
                  <ReviewSummary values={values} />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {sec.items.map((it, ii) =>
                      isTable(it) ? (
                        <ApprovalsTable key={ii} item={it} values={values} set={set} lang={lang} />
                      ) : (
                        <FieldControl
                          key={it.name}
                          f={it}
                          values={values}
                          set={set}
                          lang={lang}
                          invalid={showErrors && !!it.required && missing(it, values)}
                        />
                      ),
                    )}
                  </div>
                )}
              </section>
            ))
          ) : (
            <FeeStep
              loading={fee.isPending}
              fee={fee.data}
              error={fee.isError}
              submitting={mutation.isPending}
              onSubmit={onSubmit}
            />
          )}

          <div className="flex flex-wrap justify-between gap-3 no-print">
            <RippleButton variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
              ← Previous
            </RippleButton>
            {step < total - 1 && <RippleButton onClick={next}>Next →</RippleButton>}
          </div>
        </main>
      </div>
      <footer className="border-t border-border px-4 py-6 text-center text-xs text-muted-foreground no-print">
        Prefer paper?{" "}
        <label className="sr-only" htmlFor="footer-pdf-lang">
          Application PDF language
        </label>
        <select
          id="footer-pdf-lang"
          value={pdfLang}
          onChange={(e) => setPdfLang(e.target.value as Lang)}
          className="mr-2 rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
        >
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
          <option value="hi">हिन्दी</option>
        </select>
        <button
          type="button"
          className="font-semibold text-primary underline underline-offset-2 disabled:opacity-50"
          disabled={blankMutation.isPending}
          onClick={() => {
            try { sessionStorage.setItem("ezapply_pdf_lang", pdfLang); } catch {}
            blankMutation.mutate(undefined, {
              onError: () => {
                navigate({ to: "/pay/$reference", params: { reference: `BLANK-${Date.now()}` } });
              },
            });
          }}
        >
          {blankMutation.isPending ? "Opening Payment…" : "Download Application"}
        </button>{" "}
        — pay the fee, then download the blank form to fill in by hand.
        {fee.isError && (
          <span role="status" className="ml-1 text-destructive">
            Payment is temporarily unavailable.
          </span>
        )}
        <span className="mx-2">·</span>
        <Link to="/admin" className="font-semibold text-primary underline underline-offset-2">
          US
        </Link>
      </footer>
    </div>
  );
}

function ReviewSummary({ values }: { values: Values }) {
  const entries = Object.entries(values).filter(([, v]) => v !== "" && v !== false);
  if (!entries.length)
    return <p className="text-sm text-muted-foreground">No information entered yet.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      {entries.map(([k, v]) => (
        <div key={k} className="min-w-0 border-b border-border py-1.5">
          <dt className="text-xs text-muted-foreground">
            {k.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}
          </dt>
          <dd className="break-words font-medium">{v === true ? "Yes" : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function FeeStep({
  loading,
  fee,
  error,
  submitting,
  onSubmit,
}: {
  loading: boolean;
  fee: ReturnType<typeof useFee>["data"];
  error: boolean;
  submitting: boolean;
  onSubmit: () => void;
}) {
  return (
    <section className="stagger-item rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-primary">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-xs text-primary-foreground">
          14
        </span>
        Application processing fee
      </h2>
      {loading ? (
        <div className="space-y-3" data-testid="fee-skeleton">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : error || !fee ? (
        <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          The fee can't be loaded right now, so payment is unavailable. Please try again shortly.
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="text-4xl font-bold text-primary">{money(fee.amount, fee.currency)}</p>
          <p className="text-muted-foreground">{fee.taxNote}</p>
          <p>
            <span className="font-semibold">Payee:</span> {fee.payee}
          </p>
          <p>
            <span className="font-semibold">Purpose:</span> {fee.purpose}
          </p>
          <p>
            <span className="font-semibold">Refund policy:</span> {fee.refundPolicy}
          </p>
          <p className="rounded-lg bg-muted p-3 text-muted-foreground">
            You don't need to enter any UPI ID, PIN or bank details here. After you submit, you'll
            get a QR code and a button that opens your UPI app with everything filled in.
          </p>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <RippleButton variant="ghost" disabled title="Available after payment is confirmed">
          Print / Save as PDF
        </RippleButton>
        <RippleButton onClick={onSubmit} disabled={!fee || error || submitting}>
          {submitting ? "Submitting…" : "Submit application & pay"}
        </RippleButton>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Printing unlocks once your payment is confirmed.
      </p>
    </section>
  );
}
