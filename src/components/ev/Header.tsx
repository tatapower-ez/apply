import type { Lang } from "./i18n";

export function Header({
  lang,
  setLang,
  subtitle,
}: {
  lang?: Lang;
  setLang?: (l: Lang) => void;
  subtitle: string;
}) {
  return (
    <header className="hero-gradient relative overflow-hidden text-primary-foreground no-print">
      <span className="orb left-[8%] top-[-30px] h-40 w-40" />
      <span className="orb right-[12%] top-[20px] h-56 w-56 [animation-delay:-3s]" />
      <span className="orb bottom-[-50px] left-[45%] h-32 w-32 [animation-delay:-6s]" />
      <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="logo-pulse grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white">
            <img
              src={`${import.meta.env.BASE_URL}tapowerlogo.svg`}
              alt="Tata Power logo"
              width={40}
              height={40}
              className="h-10 w-10"
            />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-80">
              EV Infrastructure
            </p>
            <p className="text-sm font-semibold leading-tight sm:text-lg sm:leading-normal">
              {subtitle}
            </p>
          </div>
        </div>
        {setLang && lang && (
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-sm text-white backdrop-blur"
          >
            <option value="en" className="text-foreground">
              English
            </option>
            <option value="bn" className="text-foreground">
              বাংলা
            </option>
            <option value="hi" className="text-foreground">
              हिन्दी
            </option>
          </select>
        )}
      </div>
    </header>
  );
}
