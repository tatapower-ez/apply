import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/ev/Header";
import { RippleButton } from "@/components/ev/RippleButton";
import { Skeleton } from "@/components/ui/skeleton";
import { money } from "@/components/ev/useFee";
import { checkAdmin, confirmAdminPayment, listAdminApplications } from "@/lib/api";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin | EV Infrastructure" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <div className="min-h-screen font-sans">
      <Header subtitle="Administrator" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-5">
        {session === undefined ? <Skeleton className="h-40 w-full" /> : session ? <Dashboard email={session.user.email ?? ""} /> : <Login />}
        <Link to="/" className="mt-6 inline-block text-sm font-semibold text-primary underline">Back to the application</Link>
      </main>
    </div>
  );
}

function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const res = mode === "in"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL + "admin" } });
    setBusy(false);
    if (res.error) setMsg(mode === "in" ? "Email or password is incorrect." : res.error.message);
    else if (mode === "up" && !res.data.session) setMsg("Check your email to confirm your account, then sign in.");
  };
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-primary">{mode === "in" ? "Administrator sign in" : "Create administrator account"}</h1>
      <label className="block text-sm">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-glow mt-1 w-full rounded-lg border border-input bg-background px-3 py-2" /></label>
      <label className="block text-sm">Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="field-glow mt-1 w-full rounded-lg border border-input bg-background px-3 py-2" /></label>
      {msg && <p className="text-sm text-destructive">{msg}</p>}
      <RippleButton type="submit" disabled={busy} className="w-full">{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</RippleButton>
      <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "No account yet? Create one" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}

function Dashboard({ email }: { email: string }) {
  const qc = useQueryClient();
  const role = useQuery({ queryKey: ["is-admin", email], queryFn: checkAdmin });
  const list = useQuery({ queryKey: ["admin-apps"], queryFn: listAdminApplications, enabled: !!role.data?.admin, refetchInterval: 15000 });
  const confirm = useMutation({
    mutationFn: confirmAdminPayment,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-apps"] }),
  });
  const signOut = <button className="text-sm font-semibold text-primary underline" onClick={() => supabase.auth.signOut()}>Sign out</button>;
  if (role.isPending) return <Skeleton className="h-40 w-full" />;
  if (!role.data?.admin) return (
    <div className="rounded-2xl border border-border bg-card p-6"><p className="font-semibold">Signed in as {email}, but this account is not an administrator.</p><div className="mt-3">{signOut}</div></div>
  );
  const pending = (list.data ?? []).filter((a) => a.status !== "paid");
  const paid = (list.data ?? []).filter((a) => a.status === "paid");
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-2xl font-semibold text-primary">Payments to confirm</h1>{signOut}
      </div>
      {list.isPending ? <Skeleton className="h-32 w-full" /> : pending.length === 0 ? <p className="text-sm text-muted-foreground">No payments are waiting.</p> : (
        <ul className="space-y-3">
          {pending.map((a) => (
            <li key={a.reference} className="stagger-item grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0 text-sm">
                <p className="font-semibold break-all">{a.reference} · {money(a.amount, a.currency)}</p>
                <p className="text-muted-foreground break-words">{a.blankPrint ? "Blank form (paper)" : a.name ?? "Online form"}{a.email ? ` · ${a.email}` : ""} · {new Date(a.createdAt).toLocaleString("en-IN")}</p>
              </div>
              <RippleButton disabled={confirm.isPending} onClick={() => { if (confirm.isPending) return; if (window.confirm(`Confirm ${money(a.amount, a.currency)} received for ${a.reference}?`)) confirm.mutate(a.reference); }}>Confirm payment</RippleButton>
            </li>
          ))}
        </ul>
      )}
      {confirm.isError && <p className="text-sm text-destructive">Could not confirm that payment. Please try again.</p>}
      <h2 className="text-lg font-semibold text-primary">Confirmed</h2>
      <ul className="space-y-2 text-sm">
        {paid.map((a) => <li key={a.reference} className="break-all rounded-lg bg-muted p-3">✓ {a.reference} · {a.receipt} · {a.paidAt && new Date(a.paidAt).toLocaleString("en-IN")}</li>)}
        {paid.length === 0 && <li className="text-muted-foreground">None yet.</li>}
      </ul>
    </div>
  );
}
