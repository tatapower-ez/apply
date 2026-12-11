import raw from "@/lib/form-schema.json";
import type { T } from "./i18n";

export type Field = { name: string; type: string; label: T; options?: string[]; required?: boolean; placeholder?: string; full?: boolean };
export type TableItem = { type: "table"; name: string; headers: T[]; rows: { label: T; status: string; options: string[]; ref: string | null }[] };
export type Item = Field | TableItem;
export type Section = { num: string; title: T; notes: T[]; items: Item[] };
export const pages = raw as unknown as Section[][];
export const isTable = (i: Item): i is TableItem => i.type === "table";
