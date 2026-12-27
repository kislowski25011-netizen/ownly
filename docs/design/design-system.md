# Design system

The values live in `src/app/globals.css`. This file explains why they are what they are.

## Idea

A purchase is a line in time: ordered, delivered, return window, refund, warranty. OWNLY AI draws exactly this line, and one sentence holds the whole design together:

**Ink is time that has passed. Colour is time that is left.**

It is the only element that wants attention. Everything around it is calm: plain surfaces, few frames, one colour for "in order".

Quality references from the brief were used for one aspect each, not copied: Linear for density and keyboard use, Stripe for forms and error texts, Apple for restraint, Notion for plain language, Raycast for quick actions, Vercel and Arc for how light and dark share one structure.

## The line

The same grammar is used on the overview, in every list, on the order page, on the return page and in the spending bars. The geometry is in `src/lib/timeline.ts` (no React, tested), the drawing in `src/components/ui/line.tsx`. Nothing else in the app draws a line in time.

| Sign | Means |
|---|---|
| Ink line, 4 px, square ends | Time that has passed |
| Coloured line | Time that is left. The colour says for what: green nothing urgent, blue on its way, amber decide soon, red late |
| Upright ink mark | Today |
| Ring | The day is estimated: it follows from a usual rule or from our own expectation |
| Filled point | The day was given: by the person, a document or the shop |
| Dashes | There is no date. Nothing is measured |
| Grey track | Has not begun |

Rules that keep it honest:

- A line shows only what dates prove. A parcel without a date gets dashes, never half a bar.
- The colour of a line and the colour of its status word come from the same function, so they cannot disagree.
- The words "estimated" or "given by you" stand near the line. The ring alone is not enough.
- For screen readers the drawing is hidden and a sentence says the same: what, until when, estimated or not.
- Late is drawn backwards: the ring stands on the day that passed, red runs from there to today.

**Two scales.** The *horizon* (overview, returns, small in the order list) shows five weeks for everybody: 7 days back, 28 ahead, today always at 20 %. So lines can be compared with each other. What ends later runs off the edge and has no point. The *lifeline* (order and return page) shows one purchase from the first to the last station. Each station has its own scale, because a warranty of two years would shrink a return window of 14 days to nothing.

## Colour

Four directions were compared.

| Direction | For | Against |
|---|---|---|
| **Ink blue with forest green on cool grey (chosen)** | Reads as "in order" and "done". Leaves amber and red free for deadlines | Green is common in finance |
| Warm cream with a serif and terracotta | Friendly | The current look of generated pages. Warning amber gets lost in it |
| Black with one neon colour | Modern, sharp | Tiring for a tool with documents and tables. Poor in daylight |
| Blue on white | Familiar and trusted | Looks like a bank. Blue is needed for "on the way" |

Colours have a job, not a decoration role:

| Token | Light | Dark | Job |
|---|---|---|---|
| canvas | #f5f6f4 | #10161f | Page |
| surface | #ffffff | #17202c | Things that belong together, inputs |
| sunken | #ebeeec | #0c1119 | Quiet areas, hover |
| ink | #16233b | #e8ecf1 | Text and the primary button |
| muted | #5b6679 | #9aa6b8 | Secondary text |
| line | #dfe3e1 | #26313f | Dividers |
| control | #7d8798 | #66748a | Border of inputs |
| track | #d5dad8 | #2e3a4a | Empty part of a lifeline |
| accent | #1f6b4f | #5cc79b | Done, open window, focus |
| transit | #3558a8 | #8faef0 | On the way |
| warning | #9a5200 | #e9a84b | Needs a decision soon |
| danger | #b3382c | #f0897c | Problem, deletion |
| accent-mark | #1f8a62 | #5cc79b | Lines and points only |
| transit-mark | #3f69cf | #8faef0 | Lines and points only |
| warning-mark | #c47200 | #f0b04f | Lines and points only |
| danger-mark | #d0402f | #f5796a | Lines and points only |

The four mark colours are brighter than the text colours, because a thin line in dark green or brown looks like dirt on a light page. They reach 3 to 1 and not 4.5 in light mode, so they are never used for text.

**Contrast, calculated on canvas, surface and sunken; the lowest of the three counts:**

| | Light | Dark | Needed |
|---|---|---|---|
| Text (muted is the weakest) | 4.96 | 6.66 | 4.5 |
| Status words | 5.02 | 6.70 | 4.5 |
| Marks | 3.12 | 6.12 | 3 |
| Border of inputs | 3.10 | 3.46 | 3 |

The empty track stays below 3 to 1 on purpose: it says "not yet", and the words beside it say the same. The automatic check runs on every page in both themes.

**Green and ink.** Green means "in order": money is back, a deadline is far away. It is not the colour of the brand's buttons and not of amounts. The primary button is ink. Spending is ink too, because spending is neither good nor bad; above a budget the person set, the track behind the ink turns amber. Colour never stands alone: every status is a word with a dot.

## Type

One family, **Schibsted Grotesk**, made for a news publisher: clear figures, some character in large sizes, open licence, hosted by us so no request goes to a font service. Compared with Geist and Inter (seen on most software pages), Hanken Grotesk (softer, weaker figures) and a second serif for headlines (looked like a magazine, not a tool).

| Name | Size and line | Use |
|---|---|---|
| xs | 13/20 | Labels in charts, notes |
| sm | 14/22 | Secondary text, buttons |
| base | 15/24 | Text |
| lg | 17/24 | Section headings |
| xl | 20/26 | Key figures |
| 2xl | 26/32 | Page heading, the first sentence on phones |
| answer | 36/44 | The first sentence of the overview from 1024 px |
| Landing | 40 to 76 | Headline only |

Weights 400, 500 and 600. Sentence case. No all-caps labels and no coloured single words in headlines. Tabular figures were tried and removed: in this family they also widen commas and points, which made amounts look broken. Amounts are aligned to the right instead.

## Space, shape and depth

- Steps of 4 px. Inside a group 8 to 16, between sections 40.
- Radii: 6 small parts, 9 controls, 14 panels, 20 dialogs. Bigger things have bigger corners.
- Two shadows: a barely visible one for panels, a clear one for things that float. Nothing else casts a shadow.
- Lists stand on the page with dividers between the rows. No white box around them. Hover reaches 12 px over the edges, so the text keeps the line of the headings.
- A frame is only for something you fill in, pick up or that floats: fields, choices, a file, a dialog.
- Bars are 4 px high with square ends, like the line.
- One primary button per view. The button in the side bar is a secondary one for that reason. An answer sentence has one primary action, everything else beside it is quieter.
- The word "sample" stands once per page: in a line at the end of lists, as a tag beside the title of a single purchase.

## The first sentence

The overview has no heading "Overview". It starts with what needs doing, in ink, and what comes after it in the muted colour. `src/features/insights/answer.ts` builds both from the same rules as the lists.

- Amounts in different currencies are never added up. Then the sentence counts purchases instead.
- If a deadline is not known, the sentence says so. "Nothing is due" appears only when that is known.
- Someone who hides a sentence gets the next one, not a false all-clear.

## Motion

| What | How long | When |
|---|---|---|
| Lines draw from the left, points follow | 500 ms, points after 340 | Once per visit of the app |
| The line travels from the list to the order page | 340 ms | Opening and going back |
| Dialog, sheet | 180 to 260 ms | Opening |
| Placeholder of a page | appears after 200 ms | Only if the page takes longer |

Nothing else moves, and nothing loops except loading. Placeholders have the shape of the page that follows, so nothing jumps. With "reduce motion" everything is simply there.

## Keyboard and focus

- After a step the focus stays where the person was, or goes to the sentence that changed. After a change of page it goes to the content.
- The bar at the bottom of a phone never covers the field that has the focus. On very low screens it is no longer fixed.
- A button that is busy keeps the focus: it is marked as disabled for screen readers and ignores clicks, but it is not switched off.

## Icons

Lucide, 16 to 20 px, one line weight. In navigation and on buttons where they speed up recognition. Never as decoration next to headings. An icon without text has a name for screen readers.

## Language

- Say what happens: "Start return", "Mark as delivered". The same words in the dialog and in the confirmation.
- Errors name the cause and the way out: "No connection to the server. Nothing was changed. Try again."
- Empty pages say what to do first.
- Uncertain things are called uncertain: "estimated", "you", "sample".
- No exclamation marks, no apologies, no jokes about money.

## Theme

Follows the device. Settings can fix light or dark. The choice is applied before the first paint, so nothing flashes.
