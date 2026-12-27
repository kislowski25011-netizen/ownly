import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  menu,
  above,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** One small button that stays beside the title, also on a phone. */
  menu?: ReactNode;
  above?: ReactNode;
}) {
  return (
    <header className={cn("mb-6 flex items-start justify-between gap-x-6 gap-y-4 sm:mb-8", !menu && "flex-wrap")}>
      <div className="min-w-0">
        {above}
        {/* The first line is as high as a button, so headings stand at the same height with and without one. */}
        <h1 className="py-1 text-2xl break-words">{title}</h1>
        {description && <div className="max-w-prose text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {menu && <div className="shrink-0">{menu}</div>}
    </header>
  );
}

/** Rows stand on the page itself. Hover reaches a little over the edges, so the text stays in line with the headings. */
export const rowStyle = "-mx-3 rounded-md px-3 transition-colors hover:bg-sunken focus-visible:-outline-offset-2";
export const linkStyle = "underline decoration-line underline-offset-4 hover:text-ink hover:decoration-current";

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0", className)}>
      <div className="mb-3 flex min-h-9 items-center justify-between gap-4">
        <h2 className="text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Only for inputs that belong together. Lists stand on the page with dividers. */
export const Panel = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div className={cn("rounded-lg border bg-surface", className)} {...props} />
);

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
