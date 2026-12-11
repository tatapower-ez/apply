import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { pages, isTable } from "@/components/ev/schema";
import { t } from "@/components/ev/i18n";
import { getApplicationStatus } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/print/$reference")({
  head: () => ({
    meta: [
      { title: "Printable application form | EV Infrastructure" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PrintPage,
});

function PrintPage() {
  const { reference } = Route.useParams();
  const status = useQuery({
    queryKey: ["application-status", reference],
    queryFn: () => getApplicationStatus(reference),
    retry: false,
  });
  const app = status.data;
  const paid = app?.status === "paid";

  useEffect(() => {
    if (paid) document.body.dataset["printAllowed"] = "true";
    return () => {
      delete document.body.dataset["printAllowed"];
    };
  }, [paid]);

  return (
    <div className="min-h-screen font-sans">
      <div className="no-print">
        <Header subtitle="Printable application form · EVCI-01" />
      </div>
      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8">
        {status.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : !paid ? (
          <div className="rounded-2xl border border-border bg-card p-7">
            <p className="font-semibold">
              The form is available only after your payment is confirmed.
            </p>
            <Link
              to={app ? "/pay/$reference" : "/"}
              params={{ reference }}
              className="mt-3 inline-block text-sm font-semibold text-primary underline"
            >
              {app ? "Go to payment" : "Back to the application"}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <p className="text-sm text-muted-foreground">
                Print this form or save it as a PDF, then fill it in by hand.
              </p>
              <RippleButton
                onClick={async () => {
                  try {
                    const { downloadApplicationPdf } = await import("@/lib/application-pdf");
                    downloadApplicationPdf(app.reference, app.receiptReference);
                  } catch (error) {
                    toast.error(
                      error instanceof Error
                        ? error.message
                        : "The application PDF could not be downloaded.",
                    );
                  }
                }}
              >
                Download application PDF
              </RippleButton>
              <RippleButton onClick={() => window.print()}>Print / Save as PDF</RippleButton>
            </div>
            <article className="space-y-6 bg-white text-black">
              <header className="border-b-2 border-black pb-3">
                <h1 className="text-xl font-bold">
                  EV Charging Station Project & Site Application (EVCI-01)
                </h1>
                <p className="text-sm">
                  Application reference: <strong>{app.reference}</strong> · Fee paid · Receipt{" "}
                  {app.receiptReference}
                </p>
              </header>
              {pages.flat().map((sec) => (
                <section key={sec.num} className="break-inside-avoid-page space-y-3">
                  <h2 className="text-base font-bold">
                    {sec.num}. {t(sec.title, "en")}
                  </h2>
                  {sec.notes.map((n, i) => (
                    <p key={i} className="text-xs italic">
                      {t(n, "en")}
                    </p>
                  ))}
                  {sec.items.map((it, i) =>
                    isTable(it) ? (
                      <table key={i} className="w-full border-collapse text-xs">
                        <thead>
                          <tr>
                            {it.headers.map((h, hi) => (
                              <th key={hi} className="border border-black p-1 text-left">
                                {t(h, "en")}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {it.rows.map((r, ri) => (
                            <tr key={ri}>
                              <td className="border border-black p-1">{t(r.label, "en")}</td>
                              {it.headers.slice(1).map((_, ci) => (
                                <td key={ci} className="h-8 border border-black" />
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : it.type === "checkbox" ? (
                      <p key={it.name} className="flex gap-2 text-sm">
                        <span className="mt-0.5 inline-block h-4 w-4 shrink-0 border border-black" />
                        {t(it.label, "en")}
                      </p>
                    ) : (
                      <div key={it.name} className="text-sm">
                        <p className="font-medium">
                          {t(it.label, "en")}
                          {it.required ? " *" : ""}
                        </p>
                        {it.type === "select" && it.options ? (
                          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                            {it.options.map((o) => (
                              <span key={o} className="flex items-center gap-1">
                                <span className="inline-block h-3 w-3 border border-black" />
                                {o}
                              </span>
                            ))}
                          </p>
                        ) : (
                          <div
                            className={
                              it.type === "textarea"
                                ? "mt-1 h-16 border-b border-black"
                                : "mt-1 h-6 border-b border-black"
                            }
                          />
                        )}
                      </div>
                    ),
                  )}
                </section>
              ))}
              <footer className="grid grid-cols-2 gap-8 pt-8 text-sm">
                <div>
                  <div className="h-10 border-b border-black" />
                  Signature of applicant
                </div>
                <div>
                  <div className="h-10 border-b border-black" />
                  Date & place
                </div>
              </footer>
            </article>
          </>
        )}
      </main>
    </div>
  );
}
