export type Lang = "en" | "bn" | "hi";
export type T = { en: string; bn?: string; hi?: string };
export const t = (x: T | null | undefined, lang: Lang) => (x ? x[lang] ?? x.en : "");
