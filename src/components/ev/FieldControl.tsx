import { cn } from "@/lib/utils";
import { t, type Lang } from "./i18n";
import type { Field, TableItem } from "./schema";

type Values = Record<string, string | boolean>;
const base = "field-glow w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm";

export function FieldControl({ f, values, set, lang, invalid }: { f: Field; values: Values; set: (k: string, v: string | boolean) => void; lang: Lang; invalid: boolean }) {
  const id = `f-${f.name}`;
  const v = values[f.name];
  if (f.type === "checkbox") {
    const on = v === true;
    return (
      <label htmlFor={id} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition-all",
        on ? "border-brand-2 bg-accent shadow-[0_0_0_3px_var(--color-accent)]" : "border-border bg-card hover:border-ring", invalid && "border-destructive", f.full !== false && "sm:col-span-2")}>
        <input id={id} type="checkbox" checked={on} onChange={(e) => set(f.name, e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand-2)]" />
        <span>{t(f.label, lang)}{f.required && " *"}</span>
      </label>
    );
  }
  const str = typeof v === "string" ? v : "";
  return (
    <div className={cn("grid gap-1.5", f.full && "sm:col-span-2")}>
      <label htmlFor={id} className="text-sm font-medium">{t(f.label, lang)}{f.required && <span className="text-destructive"> *</span>}</label>
      {f.type === "select" ? (
        <select id={id} value={str} onChange={(e) => set(f.name, e.target.value)} className={cn(base, invalid && "border-destructive")}>
          <option value="">—</option>
          {f.options?.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : f.type === "textarea" ? (
        <textarea id={id} rows={3} value={str} onChange={(e) => set(f.name, e.target.value)} className={cn(base, invalid && "border-destructive")} />
      ) : (
        <input id={id} type={f.type} value={str} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} className={cn(base, invalid && "border-destructive")} />
      )}
      {invalid && <p className="text-xs text-destructive">This field is required.</p>}
    </div>
  );
}

export function ApprovalsTable({ item, values, set, lang }: { item: TableItem; values: Values; set: (k: string, v: string) => void; lang: Lang }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border sm:col-span-2">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left">
          <tr>{item.headers.map((h, i) => <th key={i} className="px-3 py-2 font-semibold">{t(h, lang)}</th>)}</tr>
        </thead>
        <tbody>
          {item.rows.map((r) => (
            <tr key={r.status} className="border-t border-border">
              <td className="px-3 py-2">{t(r.label, lang)}</td>
              <td className="px-3 py-2">
                <select aria-label={`${r.label.en} status`} value={String(values[r.status] ?? "")} onChange={(e) => set(r.status, e.target.value)} className={base}>
                  <option value="">—</option>{r.options.map((o) => <option key={o}>{o}</option>)}
                </select>
              </td>
              <td className="px-3 py-2">
                {r.ref && <input aria-label={`${r.label.en} reference`} value={String(values[r.ref] ?? "")} onChange={(e) => set(r.ref!, e.target.value)} className={base} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
