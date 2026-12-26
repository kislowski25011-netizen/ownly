import { cn } from "@/lib/utils";

/** The ring is the lifeline closed into an O: four stages, one of them running. */
export function LogoMark({ className }: { className?: string }) {
  const arc = 2 * Math.PI * 11;
  const part = arc / 4;
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)} fill="none" strokeWidth="5.5">
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx="16"
          cy="16"
          r="11"
          strokeDasharray={`${part - 2.4} ${arc}`}
          strokeDashoffset={-1.2}
          transform={`rotate(${i * 90 - 90} 16 16)`}
          className={i === 0 ? "stroke-accent" : "stroke-ink"}
        />
      ))}
    </svg>
  );
}
export const Logo = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-2.5 text-lg font-semibold tracking-[-0.01em]", className)}>
    <LogoMark />
    OWNLY AI
  </span>
);
