# Design system

The values live in `src/app/globals.css`. This file explains why they are what they are.

## Idea

A purchase is a line in time: ordered, delivered, return window, refund, warranty. OWNLY AI draws exactly this line, the **lifeline**. Every purchase has one, it fills up as days pass, and it is the only element that wants attention. Everything around it is calm: plain surfaces, few frames, one colour for "in order".

Quality references from the brief were used for one aspect each, not copied: Linear for density and keyboard use, Stripe for forms and error texts, Apple for restraint, Notion for plain language, Raycast for quick actions, Vercel and Arc for how light and dark share one structure.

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
| control | #8a93a2 | #66748a | Border of inputs |
| track | #d5dad8 | #2e3a4a | Empty part of a lifeline |
| accent | #1f6b4f | #5cc79b | Done, open window, focus |
| transit | #3558a8 | #8faef0 | On the way |
| warning | #9a5200 | #e9a84b | Needs a decision soon |
| danger | #b3382c | #f0897c | Problem, deletion |

**Contrast, calculated:** in light mode text pairs reach at least 5.35 to 1, input borders 3.10. In dark mode text reaches at least 6.66 and borders 3.46. WCAG 2.2 AA asks for 4.5 and 3. The automatic check runs on every page in both themes.

The primary button is ink, not green, because green already means "in order". Colour never stands alone: every status is a word with a dot.

## Type

One family, **Schibsted Grotesk**, made for a news publisher: clear figures, some character in large sizes, open licence, hosted by us so no request goes to a font service. Compared with Geist and Inter (seen on most software pages), Hanken Grotesk (softer, weaker figures) and a second serif for headlines (looked like a magazine, not a tool).

| Name | Size and line | Use |
|---|---|---|
| xs | 13/20 | Labels in charts, notes |
| sm | 14/22 | Secondary text, buttons |
| base | 15/24 | Text |
| lg | 17/24 | Section headings |
| xl | 20/26 | Key figures |
| 2xl | 26/32 | Page heading |
| Landing | 40 to 76 | Headline only |

Weights 400, 500 and 600. Sentence case. No all-caps labels and no coloured single words in headlines. Tabular figures were tried and removed: in this family they also widen commas and points, which made amounts look broken. Amounts are aligned to the right instead.

## Space, shape and depth

- Steps of 4 px. Inside a group 8 to 16, between sections 40.
- Radii: 6 small parts, 9 controls, 14 panels, 20 dialogs. Bigger things have bigger corners.
- Two shadows: a barely visible one for panels, a clear one for things that float. Nothing else casts a shadow.
- Lists are lists with dividers. A frame is used only when a group would fall apart without it.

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
