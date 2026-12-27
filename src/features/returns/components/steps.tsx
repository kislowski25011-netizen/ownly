import { cn } from "@/lib/utils";

export type StepLine = { label: string; detail: string; state: "done" | "now" | "later" };

/** How far a return is, with the day of each step. The filled dot is done, the ring is next. */
export function Steps({ steps, label }: { steps: StepLine[]; label: string }) {
  return (
    <ol aria-label={label} className="grid">
      {steps.map((s) => (
        <li key={s.label} className="group grid grid-cols-[14px_minmax(0,1fr)] gap-x-4">
          <span aria-hidden className="flex flex-col items-center">
            <span
              className={cn(
                "mt-1.5 size-3.5 shrink-0 rounded-full border-2",
                s.state === "done" ? "border-ink bg-ink" : s.state === "now" ? "border-ink" : "border-control",
              )}
            />
            <span className={cn("w-0.5 flex-1 group-last:hidden", s.state === "done" ? "bg-ink" : "bg-track")} />
          </span>
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 pb-4 group-last:pb-0">
            <span className={cn("font-medium", s.state === "later" && "text-muted")}>{s.label}</span>
            <span className="text-sm text-muted">{s.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
