import { useState, type ButtonHTMLAttributes, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost";
const styles: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground",
  secondary: "bg-accent text-accent-foreground",
  ghost: "border border-border bg-card text-foreground",
};

export function RippleButton({ className, variant = "primary", onClick, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const [dots, setDots] = useState<{ id: number; x: number; y: number }[]>([]);
  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dot = { id: Date.now(), x: e.clientX - r.left, y: e.clientY - r.top };
    setDots((d) => [...d, dot]);
    setTimeout(() => setDots((d) => d.filter((x) => x.id !== dot.id)), 650);
    onClick?.(e);
  };
  return (
    <button {...rest} onClick={handle}
      className={cn("btn-lift inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55", styles[variant], className)}>
      {dots.map((d) => <span key={d.id} className="ripple-dot" style={{ left: d.x, top: d.y }} />)}
      <span className="relative">{children}</span>
    </button>
  );
}
