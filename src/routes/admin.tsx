import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { money } from "@/components/ev/useFee";
import {
  checkAdmin,
  confirmAdminPayment,
  fetchAdminScreenshotBlob,
  getAdminSession,
  listAdminApplications,
  loginAdmin,
  logoutAdmin,
} from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin | EV Infrastructure" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [session, setSession] = useState<{ username: string } | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((s) => { if (active) setSession(s ? { username: s.username } : null); })
      .catch(() => { if (active) setSession(null); });
    return () => { active = false; };
  }, []);
  const handleSignOut = async () => {
    await logoutAdmin();
    setSession(null);
  };
  return (
    <div className="min-h-screen font-sans">
      <Header subtitle="Administrator" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-5">
        {session === undefined ? (
          <Skeleton className="h-40 w-full" />
        ) : session ? (
          <Dashboard username={session.username} onSignOut={handleSignOut} />
        ) : (
          <Login onSuccess={(username) => setSession({ username })} />
        )}
        <Link to="/" className="mt-6 inline-block text-sm font-semibold text-primary underline">
          Back to the application
        </Link>
      </main>
    </div>
  );
}

function Login({ onSuccess }: { onSuccess: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await loginAdmin(username, password);
      onSuccess(res.username);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Username or password is incorrect.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-primary">Administrator sign in</h1>
      <label className="block text-sm">
        Username
        <input
          type="text"
          required
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="field-glow mt-1 w-full rounded-lg border border-input bg-background px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field-glow mt-1 w-full rounded-lg border border-input bg-background px-3 py-2"
        />
      </label>
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      <RippleButton type="submit" disabled={busy} className="w-full">
        {busy ? "Please wait…" : "Sign in"}
      </RippleButton>
    </form>
  );
}

function Dashboard({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const qc = useQueryClient();
  const [preview, setPreview] = useState<{
    reference: string;
    url: string;
    filename: string;
  } | null>(null);
  const [loadingRef, setLoadingRef] = useState<string | null>(null);
  const role = useQuery({ queryKey: ["is-admin", username], queryFn: checkAdmin, retry: false });
  const list = useQuery({
    queryKey: ["admin-apps"],
    queryFn: listAdminApplications,
    enabled: !!role.data?.admin,
    refetchInterval: 15000,
  });
  const confirm = useMutation({
    mutationFn: confirmAdminPayment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-apps"] }),
  });

  useEffect(() => {
    if (role.isError) onSignOut();
  }, [role.isError, onSignOut]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const handleOpenScreenshot = async (ref: string, downloadImmediately: boolean) => {
    setLoadingRef(ref);
    try {
      const { blob, filename } = await fetchAdminScreenshotBlob(ref);
      const url = URL.createObjectURL(blob);
      if (downloadImmediately) {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } else {
        setPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { reference: ref, url, filename };
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load payment screenshot.");
    } finally {
      setLoadingRef(null);
    }
  };

  if (role.isPending) return <Skeleton className="h-40 w-full" />;
  const pending = (list.data ?? []).filter((a) => a.status !== "paid");
  const paid = (list.data ?? []).filter((a) => a.status === "paid");

  return (
    <div className="space-y-6">
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl border border-border bg-card p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-primary">
                Payment Screenshot · {preview.reference}
              </h2>
              <div className="flex items-center gap-2">
                <a
                  href={preview.url}
                  download={preview.filename}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(preview.url);
                    setPreview(null);
                  }}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
            <img
              src={preview.url}
              alt={`Payment screenshot for ${preview.reference}`}
              className="mx-auto max-h-[70vh] w-auto rounded-lg border border-border object-contain"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-2xl font-semibold text-primary">Payments to confirm</h1>
        <button type="button" className="text-sm font-semibold text-primary underline" onClick={onSignOut}>
          Sign out ({username})
        </button>
      </div>
      {list.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : pending.length === 0 ? (
        <p className="text-sm text-muted-foreground">No payments are waiting.</p>
      ) : (
        <ul className="space-y-3">
          {pending.map((a) => (
            <li key={a.reference} className="stagger-item grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0 text-sm">
                <p className="font-semibold break-all">{a.reference} · {money(a.amount, a.currency)}</p>
                <p className="text-muted-foreground break-words">
                  {a.blankPrint ? "Blank form (paper)" : a.name ?? "Online form"}
                  {a.email ? ` · ${a.email}` : ""} · {new Date(a.createdAt).toLocaleString("en-IN")}
                </p>
                {a.hasScreenshot && (
                  <p className="mt-1 text-xs font-semibold text-success">
                    ✓ Payment screenshot attached
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.hasScreenshot && (
                  <>
                    <button
                      type="button"
                      disabled={loadingRef === a.reference}
                      onClick={() => void handleOpenScreenshot(a.reference, false)}
                      className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-primary hover:bg-muted"
                    >
                      {loadingRef === a.reference ? "Loading…" : "View screenshot"}
                    </button>
                    <button
                      type="button"
                      disabled={loadingRef === a.reference}
                      onClick={() => void handleOpenScreenshot(a.reference, true)}
                      className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-primary hover:bg-muted"
                    >
                      Download
                    </button>
                  </>
                )}
                <RippleButton
                  disabled={confirm.isPending}
                  onClick={() => {
                    if (confirm.isPending) return;
                    if (window.confirm(`Confirm ${money(a.amount, a.currency)} received for ${a.reference}?`)) {
                      confirm.mutate(a.reference);
                    }
                  }}
                >
                  Confirm payment
                </RippleButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {confirm.isError && <p className="text-sm text-destructive">Could not confirm that payment. Please try again.</p>}
      <h2 className="text-lg font-semibold text-primary">Confirmed</h2>
      <ul className="space-y-2 text-sm">
        {paid.map((a) => (
          <li key={a.reference} className="flex flex-wrap items-center justify-between gap-2 break-all rounded-lg bg-muted p-3">
            <span>
              ✓ {a.reference} · {a.receipt} · {a.paidAt && new Date(a.paidAt).toLocaleString("en-IN")}
            </span>
            {a.hasScreenshot && (
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenScreenshot(a.reference, false)}
                  className="text-xs font-semibold text-primary underline"
                >
                  View screenshot
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenScreenshot(a.reference, true)}
                  className="text-xs font-semibold text-primary underline"
                >
                  Download
                </button>
              </span>
            )}
          </li>
        ))}
        {paid.length === 0 && <li className="text-muted-foreground">None yet.</li>}
      </ul>
    </div>
  );
}
