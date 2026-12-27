"use client";

import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Meter } from "@/components/ui/bar-chart";
import { buttonStyles } from "@/components/ui/button";
import { Status } from "@/components/ui/feedback";
import { Line, MARK } from "@/components/ui/line";
import { LifelineMorph } from "@/components/ui/lifeline";
import { linkStyle } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { OrderLink } from "@/features/orders/components/order-link";
import { useT } from "@/i18n/client";
import { addDays, monthRange } from "@/lib/dates";
import { formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { drawHorizon } from "@/lib/timeline";
import { cn } from "@/lib/utils";
import { VIEWS, type Item, type Note, type Period, type Scene, type View, type ViewId } from "../scene";
import { atDay, MOST_BLOCKS, reachOf, untilDay } from "../stage/arrange";
import { StageView, type StageControl } from "./stage-view";

export type Budget = { ratio: number; text: string; rest: string };
type Row = Pick<Item, "id" | "tone" | "spoken" | "amount" | "why" | "time">;

const more = cn("text-sm text-muted", linkStyle);

/**
 * The overview as one screen: the sentence, the parcels, the list that says the same in words, and five views to choose
 * from. Everything the parcels show can be read and reached without them.
 */
export function OverviewDesk({
  scene,
  initialView,
  answer,
  plain,
  also,
  budget,
  hint,
}: {
  scene: Scene;
  initialView: ViewId;
  /** The first sentence of the start view with its buttons. */
  answer: ReactNode;
  /** The time line without 3D, for browsers that cannot draw it. */
  plain: ReactNode;
  /** What is waiting and has no parcel of its own to stand for it. */
  also: { id: string; text: string; href: string }[];
  budget: Budget | null;
  hint: { text: string; because: string; href: string } | null;
}) {
  const t = useT();
  const id = useId();
  const [viewId, setViewId] = useState(initialView);
  const [months, setMonths] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [day, setDay] = useState(0);
  const [failed, setFailed] = useState(false);
  const control = useRef<StageControl | null>(null);
  const [header, panel, dock, controls] = [
    useRef<HTMLElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
    useRef<HTMLDivElement>(null),
  ];
  const around = useMemo(() => [header, panel, dock, controls], [header, panel, dock, controls]);
  const list = useRef<HTMLDivElement>(null);

  const view = scene.views[viewId];
  const period = scene.periods.find((p) => p.months === months)!;
  const rows = useMemo(() => rowsOf(view, period, scene), [view, period, scene]);
  const index = rows.findIndex((r) => r.id === selected);
  const open = rows[index];

  const choose = (next: ViewId) => {
    if (next === viewId) return;
    setViewId(next);
    setSelected(null);
    setHovered(null);
    setDay(0);
    const url = new URL(window.location.href);
    if (next === "next") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    window.history.replaceState(null, "", url);
  };
  /** Back to the list, with the focus on the row it came from. */
  const close = useCallback(() => {
    const last = selected;
    setSelected(null);
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>(`[data-row="${last}"]`)?.focus({ preventScroll: true }),
    );
  }, [selected]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]")) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  // On a phone the open parcel and what is written about it share the screen.
  const scenery = useRef<HTMLDivElement>(null);
  const opened = Boolean(open);
  useEffect(() => {
    if (opened && window.matchMedia("(width < 64rem)").matches)
      scenery.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [opened]);
  useEffect(() => {
    const tab = document.getElementById(`${id}-${viewId}`);
    const row = tab?.parentElement;
    if (tab && row)
      row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [id, viewId]);

  const onTabKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const at = VIEWS.indexOf(viewId);
    const to = step ? (at + step + VIEWS.length) % VIEWS.length : { Home: 0, End: VIEWS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(VIEWS[to]!);
    document.getElementById(`${id}-${VIEWS[to]}`)?.focus();
  };

  const heading = viewId === "spending" ? period : view;
  return (
    <div data-desk={failed ? undefined : ""} className={cn("flex flex-col", !failed && "lg:absolute lg:inset-0")}>
      <header
        ref={header}
        className={cn(
          "relative z-1",
          !failed &&
            "lg:pointer-events-none lg:mr-[21rem] lg:px-8 lg:pt-7 xl:mr-[23.5rem] short:pt-4 lg:[&_a]:pointer-events-auto lg:[&_button]:pointer-events-auto",
        )}
      >
        {viewId === "next" ? (
          answer
        ) : (
          <div key={`${viewId}${months}`} className="animate-rise" aria-live="polite">
            <h1 className="max-w-3xl text-2xl break-words tall:lg:text-answer short:text-xl">
              {heading.title}
              {heading.second && (
                <span className="block text-muted max-lg:mt-1 max-lg:text-lg max-lg:tracking-normal">
                  {" "}
                  {heading.second}
                </span>
              )}
            </h1>
          </div>
        )}
      </header>

      <div
        ref={dock}
        role="tablist"
        aria-label={t("What to show")}
        onKeyDown={onTabKey}
        className={cn(
          "relative z-1 mt-5 grid [scrollbar-width:none] auto-cols-[8.25rem] grid-flow-col gap-1 overflow-x-auto rounded-lg bg-sunken p-1 max-sm:-mx-4 max-sm:rounded-none max-sm:px-4 sm:auto-cols-fr",
          !failed && "lg:absolute lg:inset-x-4 lg:bottom-4 lg:mt-0",
        )}
      >
        <span
          aria-hidden
          className="absolute top-1 bottom-1 left-1 w-[calc((100%-1.5rem)/5)] rounded-[12px] bg-surface shadow-lift transition-transform duration-300 ease-out max-sm:hidden"
          style={{ transform: `translateX(calc(${VIEWS.indexOf(viewId)} * (100% + 0.25rem)))` }}
        />
        {VIEWS.map((v) => (
          <button
            key={v}
            id={`${id}-${v}`}
            type="button"
            role="tab"
            aria-selected={v === viewId}
            aria-controls={`${id}-panel`}
            tabIndex={v === viewId ? 0 : -1}
            onClick={() => choose(v)}
            className={cn(
              "relative min-w-0 rounded-[12px] px-2 py-1.5 text-left transition-[color,transform] duration-150 active:scale-[0.985] sm:px-3 lg:py-2",
              v === viewId ? "max-sm:bg-surface max-sm:shadow-lift" : "text-muted hover:text-ink",
            )}
          >
            <span className={cn("block truncate text-sm", v === viewId && "font-semibold")}>{scene.views[v].name}</span>
            <span className="block truncate text-xs text-muted">{scene.views[v].figure}</span>
          </button>
        ))}
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${viewId}`} className="contents">
        {!failed ? (
          <div
            ref={scenery}
            className={cn(
              "relative -mx-4 mt-1 scroll-mt-2 sm:-mx-6 sm:h-[24rem] lg:absolute lg:inset-0 lg:m-0 lg:h-auto",
              view.groups.length > 0 && view.groups.length < 3 && !open ? "h-[15rem]" : "h-[20rem]",
            )}
          >
            <StageView
              scene={scene}
              view={view}
              period={period}
              selected={open ? open.id : null}
              hovered={hovered}
              around={around}
              control={control}
              onPick={(next) => (next && rows.some((r) => r.id === next) ? setSelected(next) : setSelected(null))}
              onHover={setHovered}
              onDay={setDay}
              onFail={() => setFailed(true)}
            />
          </div>
        ) : (
          viewId === "next" && <div className="mt-8">{plain}</div>
        )}

        <div
          ref={controls}
          className={cn(
            "relative z-1 mt-1 min-h-6",
            !failed && "lg:absolute lg:right-[21rem] lg:bottom-24 lg:left-8 lg:mt-0 xl:right-[23.5rem]",
          )}
        >
          {open ? null : viewId === "next" ? (
            !failed &&
            view.items.length > 0 && <Time scene={scene} view={view} day={day} control={control} onDay={setDay} />
          ) : viewId === "spending" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Segmented
                label={t("Period||of time")}
                value={String(months)}
                onValue={(next) => {
                  setMonths(Number(next));
                  setSelected(null);
                }}
                options={scene.periods.map((p) => ({
                  value: String(p.months),
                  label: <Months n={p.months} />,
                }))}
              />
              <p className="text-xs text-muted">
                {t("One parcel is one purchase. The higher, the more expensive.")} {period.others}
              </p>
            </div>
          ) : null}
        </div>

        <div
          ref={panel}
          className={cn(
            "relative z-1 mt-6 min-w-0",
            !failed &&
              "lg:absolute lg:top-4 lg:right-4 lg:bottom-24 lg:mt-0 lg:flex lg:w-[19rem] lg:flex-col lg:overflow-hidden lg:rounded-lg lg:bg-surface lg:shadow-raise xl:w-[21.5rem]",
          )}
        >
          <div ref={list} className="contents">
            {open ? (
              <Detail
                key={open.id}
                row={open}
                scene={scene}
                day={viewId === "next" ? day : 0}
                onClose={close}
                onStep={(by) => setSelected(rows[(index + by + rows.length) % rows.length]!.id)}
                place={rows.length > 1 ? t("{n} of {total}", { n: index + 1, total: rows.length }) : null}
              />
            ) : (
              <Panel
                key={viewId}
                scene={scene}
                view={view}
                period={period}
                day={day}
                hovered={hovered}
                also={viewId === "next" ? also : []}
                onHover={setHovered}
                onOpen={setSelected}
                top={viewId === "spending" && <Budgets budget={budget} />}
                bottom={viewId === "spending" && hint}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Every purchase of a view once, in the order of the list. */
function rowsOf(view: View, period: Period, scene: Scene): Row[] {
  if (view.id === "spending")
    return [...period.columns].reverse().flatMap((c) =>
      c.blocks.map((b): Row => ({
        id: b.id,
        tone: scene.cards[b.id]!.tone,
        spoken: scene.cards[b.id]!.status,
        amount: b.amount,
        why: b.why,
      })),
    );
  return view.groups.length ? view.groups.flatMap((g) => view.items.filter((i) => i.group === g.id)) : view.items;
}

const Tight = ({ children }: { children: string }) => <span className="-mx-2 whitespace-nowrap">{children}</span>;

function Months({ n }: { n: number }) {
  const t = useT();
  return (
    <span className="whitespace-nowrap">
      <span className="sm:hidden">{t("{n} mo.", { n })}</span>
      <span className="max-sm:hidden">{t.count(n, "1 month", "{n} months")}</span>
    </span>
  );
}

/** Pulls the time ahead and says what happens until then. */
function Time({
  scene,
  view,
  day,
  control,
  onDay,
}: {
  scene: Scene;
  view: View;
  day: number;
  control: { current: StageControl | null };
  onDay: (day: number) => void;
}) {
  const t = useT();
  const id = useId();
  const reach = reachOf(view.items);
  const date = formatNear(addDays(scene.today, day), scene.locale, scene.today);
  const { windows, parcels, money, send } = untilDay(view.items, day);
  const worth = (amounts: { minor: number; currency: string }[]) =>
    amounts.filter((a) => a.minor > 0).map((a) => formatMoney(a.minor, a.currency, scene.locale)).join(", "); // prettier-ignore
  const parts = [
    windows.count > 0 && {
      tone: "warning" as const,
      text: t.count(windows.count, "1 return window ends", "{n} return windows end"),
      sum: worth(windows.amounts),
    },
    send > 0 && {
      tone: "danger" as const,
      text: t.count(send, "1 return is too late", "{n} returns are too late"),
      sum: "",
    },
    parcels.count > 0 && {
      tone: "transit" as const,
      text: t.count(parcels.count, "1 parcel is due", "{n} parcels are due"),
      sum: "",
    },
    money.count > 0 && { tone: "accent" as const, text: t("money expected, estimated"), sum: worth(money.amounts) },
  ].filter((p) => p !== false);
  const go = (next: number, smooth: boolean) => {
    onDay(next);
    control.current?.day(next, smooth);
  };
  return (
    <div>
      <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-sm short:text-xs" aria-live="polite">
        {day === 0 ? (
          <label htmlFor={id} className="text-muted">
            {t("Pull the time ahead and see what happens if you change nothing.")}
          </label>
        ) : (
          <>
            <span className="font-medium">{t("Until {date}, if you change nothing:", { date })}</span>
            {parts.length === 0 && <span className="text-muted">{t("nothing happens")}</span>}
            {parts.map((p) => (
              <span key={p.text} className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cn("size-1.5 rounded-full", MARK[p.tone])} />
                {p.text}
                {p.sum && <span className="font-medium">{p.sum}</span>}
              </span>
            ))}
          </>
        )}
        <p className={cn("flex flex-wrap gap-x-4 text-xs text-muted lg:ml-auto", day > 0 && "lg:hidden")}>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full border-2 border-muted" />
            {t("estimated")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-muted" />
            {t("known")}
          </span>
        </p>
      </div>
      <div className="mt-1 flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={reach}
          value={day}
          aria-label={t("Pull the time ahead")}
          aria-valuetext={day === 0 ? t("Today") : date}
          onChange={(e) => go(Number(e.target.value), false)}
          className="time-range max-w-2xl min-w-0 flex-1 rounded-full"
          style={{ "--share": `${(day / reach) * 100}%` } as React.CSSProperties}
        />
        <button
          type="button"
          onClick={() => go(0, true)}
          disabled={day === 0}
          className={cn(buttonStyles({ variant: "secondary", size: "sm" }), "transition-opacity disabled:opacity-0")}
        >
          {t("Back to today")}
        </button>
      </div>
    </div>
  );
}

function Budgets({ budget }: { budget: Budget | null }) {
  const t = useT();
  return (
    <div className="border-b px-1 pb-4 lg:px-4 lg:pt-4">
      {budget ? (
        <>
          <Meter ratio={budget.ratio} label={t("Budget used")} text={budget.text} className="mb-2" />
          <p className="text-sm text-muted">{budget.rest}</p>
        </>
      ) : (
        <Link href="/spending" className={more}>
          {t("Set a monthly budget")}
        </Link>
      )}
    </div>
  );
}

function Panel({
  scene,
  view,
  period,
  day,
  hovered,
  also,
  top,
  bottom,
  onHover,
  onOpen,
}: {
  scene: Scene;
  view: View;
  period: Period;
  day: number;
  hovered: string | null;
  also: { id: string; text: string; href: string }[];
  top: ReactNode;
  bottom: { text: string; because: string; href: string } | null | false;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const [second, setSecond] = useState(false);
  const row = (r: Row) => (
    <li key={r.id}>
      <button
        type="button"
        data-row={r.id}
        onClick={() => onOpen(r.id)}
        onPointerEnter={(e) => e.pointerType !== "touch" && onHover(r.id)}
        onPointerLeave={() => onHover(null)}
        onFocus={() => onHover(r.id)}
        onBlur={() => onHover(null)}
        className={cn(
          "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-2.5 rounded-md px-2.5 py-2 text-left transition-colors focus-visible:-outline-offset-2",
          hovered === r.id ? "bg-sunken" : "hover:bg-sunken",
        )}
      >
        <Dot row={r} day={day} />
        <span className="truncate text-sm font-medium">{scene.cards[r.id]!.title}</span>
        <span className="text-sm font-medium">{r.amount}</span>
        <span className="col-start-2 col-end-4 text-xs text-muted">
          {[scene.cards[r.id]!.title !== scene.cards[r.id]!.shop && scene.cards[r.id]!.shop, state(r, day)]
            .filter(Boolean)
            .join(", ")}
        </span>
      </button>
    </li>
  );
  const groups =
    view.id === "spending"
      ? [...period.columns]
          .reverse()
          .filter((c) => c.blocks.length > 0)
          .map((c) => ({
            id: c.id,
            name: c.spoken,
            figure: c.amount as string | null,
            rows: rowsOf(view, { ...period, columns: [c] }, scene),
            range: c.id.length === 7 ? monthRange(c.id) : null,
          }))
      : view.groups
          .map((g) => ({ ...g, rows: view.items.filter((i) => i.group === g.id) as Row[], range: null }))
          .filter((g) => g.rows.length > 0);
  const empty = view.id === "spending" ? groups.length === 0 : view.items.length === 0;
  return (
    <>
      {top}
      {view.notes && (
        <div className="lg:px-3 lg:pt-3 [&>*]:w-full">
          <Segmented
            label={t("List")}
            value={second ? "second" : "first"}
            onValue={(v) => setSecond(v === "second")}
            options={[
              { value: "first", label: <Tight>{view.id === "next" ? t("What ends when") : t("Purchases")}</Tight> },
              { value: "second", label: <Tight>{view.notes.title}</Tight> },
            ]}
          />
        </div>
      )}
      <section
        aria-label={second && view.notes ? view.notes.title : view.id === "next" ? t("What ends when") : view.name}
        className="min-h-0 flex-1 animate-fade py-3 lg:overflow-y-auto lg:px-1.5"
      >
        {second && view.notes ? (
          <Notes entries={view.notes.entries} empty={view.notes.empty} />
        ) : (
          <>
            {empty && <p className="px-2.5 py-2 text-sm text-muted">{view.empty}</p>}
            {view.id === "next" ? (
              <ol>{view.items.map(row)}</ol>
            ) : (
              groups.map((g) => (
                <div key={g.id} className="mb-3 last:mb-0">
                  <h2 className="flex justify-between gap-3 px-2.5 py-1 text-xs font-medium text-muted">
                    {g.name}
                    <span>{g.figure}</span>
                  </h2>
                  <ul>{g.rows.slice(0, view.id === "spending" ? MOST_BLOCKS : undefined).map(row)}</ul>
                  {view.id === "spending" && g.rows.length > MOST_BLOCKS && (
                    <Link
                      href={g.range ? `/orders?from=${g.range.start}&to=${g.range.end}` : "/orders"}
                      className={cn(more, "ml-2.5 inline-block py-1")}
                    >
                      {t("{n} more", { n: g.rows.length - MOST_BLOCKS })}
                    </Link>
                  )}
                </div>
              ))
            )}
            {also.length > 0 && (
              <div className="mt-3 border-t px-2.5 pt-3">
                <h2 className="text-xs font-medium text-muted">{t("Also open")}</h2>
                <ul className="mt-1 grid gap-1">
                  {also.map((a) => (
                    <li key={a.id}>
                      <Link href={a.href} className={cn("inline-block min-h-6 text-sm break-words", linkStyle)}>
                        {a.text}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
      {bottom && (
        <p className="border-t px-2.5 py-3 text-sm lg:px-4">
          <Link href={bottom.href} className="font-medium underline-offset-4 hover:underline">
            {bottom.text}
          </Link>
          <span className="block text-xs text-muted">{bottom.because}</span>
        </p>
      )}
    </>
  );
}

/** What a purchase says on the day the time was moved to. */
const state = (row: Row, day: number) => (row.time && atDay(row as Item, day).over ? row.time.later : row.spoken);

function Dot({ row, day }: { row: Row; day: number }) {
  const tone = row.time ? atDay(row as Item, day).tone : row.tone;
  return (
    <span
      aria-hidden
      className={cn("size-2 rounded-full transition-colors", tone === "neutral" ? "bg-control" : MARK[tone])}
    />
  );
}

const Notes = ({ entries, empty }: { entries: Note[]; empty: string }) =>
  entries.length === 0 ? (
    <p className="px-2.5 py-2 text-sm text-muted">{empty}</p>
  ) : (
    <ul>
      {entries.map((n) => (
        <li key={n.id}>
          <Link
            href={n.href}
            className="block rounded-md px-2.5 py-2 transition-colors hover:bg-sunken focus-visible:-outline-offset-2"
          >
            <span className="block text-sm font-medium break-words">{n.text}</span>
            <span className="block text-xs text-muted">{n.detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

/** One purchase, while its parcel stands open. */
function Detail({
  row,
  scene,
  day,
  place,
  onClose,
  onStep,
}: {
  row: Row;
  scene: Scene;
  day: number;
  /** "2 of 6". Null when there is only one. */
  place: string | null;
  onClose: () => void;
  onStep: (by: number) => void;
}) {
  const t = useT();
  const card = scene.cards[row.id]!;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const tone = row.time ? atDay(row as Item, day).tone : row.tone;
  const text = state(row, day) || card.status;
  const step = "grid size-9 place-items-center rounded-md text-muted transition-colors hover:bg-sunken hover:text-ink";
  return (
    <section aria-labelledby="purchase" className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto lg:p-3">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onClose} className={cn(buttonStyles({ variant: "quiet", size: "sm" }), "-ml-1")}>
          <ArrowLeft aria-hidden />
          {t("Back to the list")}
        </button>
        {place && (
          <span className="flex items-center text-xs text-muted">
            <button type="button" aria-label={t("Previous purchase")} onClick={() => onStep(-1)} className={step}>
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            {place}
            <button type="button" aria-label={t("Next purchase")} onClick={() => onStep(1)} className={step}>
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </span>
        )}
      </div>
      <div className="animate-rise px-2 pt-3 pb-2">
        <h2 id="purchase" ref={heading} tabIndex={-1} className="text-xl break-words outline-none">
          {card.title}
        </h2>
        {card.title !== card.shop && <p className="text-muted">{card.shop}</p>}
        {row.amount && <p className="mt-4 text-2xl font-semibold tracking-[-0.024em]">{row.amount}</p>}
        {text && (
          <Status tone={tone} className="mt-2 h-auto min-h-6 rounded-md py-0.5">
            {text}
          </Status>
        )}
        {row.time && (
          <div className="relative mt-4 h-6" aria-hidden>
            <LifelineMorph orderId={row.id} size="small">
              <span className="absolute inset-0 block">
                <Line drawing={drawHorizon(row.time, scene.today)} tone={row.tone} estimated={row.time.estimated} />
              </span>
            </LifelineMorph>
          </div>
        )}
        {row.why && <p className="mt-3 text-sm text-muted">{row.why}</p>}
        <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 border-t pt-4 text-sm">
          {card.facts.map((f) => (
            <div key={f.name} className="contents">
              <dt className="text-muted">{f.name}</dt>
              <dd className="text-right font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
        <OrderLink id={row.id} className={cn(buttonStyles(), "mt-5 w-full")}>
          {t("Open order")}
        </OrderLink>
      </div>
    </section>
  );
}
