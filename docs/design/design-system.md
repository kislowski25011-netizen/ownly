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
| Ink line, 4 px, round ends | Time that has passed |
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

**Own scale.** The *lifeline* (order page) shows one purchase from the first to the last station. Each station has its own scale, because a warranty of two years would shrink a return window of 14 days to nothing.

## Colour

White is the standard since stage 1, also on a dark device: `data-theme` is "light" unless someone chooses "Dark" or "System". The page is a white sheet on a slightly darker frame.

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
| frame | #f3f5f8 | #0c1118 | What the page lies on: side bar, quiet panels |
| canvas | #ffffff | #141a23 | Page |
| surface | #ffffff | #1b222d | Fields, buttons, things that lie higher |
| sunken | #f3f5f8 | #1f2733 | Quiet areas |
| ink | #0f1a30 | #eaeef5 | Text and the primary button |
| muted | #566278 | #9ea9bc | Secondary text |
| line | #e4e8ee | #2a3341 | Dividers |
| control | #7f8aa0 | #6f7d95 | Border of inputs |
| track | #dce1e9 | #313c4d | Empty part of a line |
| accent | #0a7350 | #5fd3a4 | Done, open window, focus |
| transit | #2456c4 | #93b4ff | On the way |
| warning | #965000 | #eeb05a | Needs a decision soon |
| danger | #b8322a | #ff9689 | Problem, deletion |
| accent-mark | #0f9a6b | #3fc48f | Lines and points only |
| transit-mark | #3b72ee | #7ea4fb | Lines and points only |
| warning-mark | #cb7600 | #f0b04f | Lines and points only |
| danger-mark | #dd4132 | #f5796a | Lines and points only |

The four mark colours are brighter than the text colours, because a thin line in dark green or brown looks like dirt on a light page. They reach 3 to 1 and not 4.5 in light mode, so they are never used for text.

**Contrast, calculated on frame, canvas, surface and sunken; the lowest counts.**

The lowest text reaches 5.13 to 1 (needed 4.5), the lowest mark or input border 3.14 (needed 3), both in light mode. Status words were also measured on their own soft background.

The empty track stays below 3 to 1 on purpose: it says "not yet", and the words beside it say the same. The automatic check runs on every page in both themes.

**One dark chapter.** The landing page has one dark part and one evening picture. Their colours stay the same in both themes and are used nowhere else.

**Cardboard.** The kraft tokens are the material of the parcel on the website. They are never a colour of the interface.

**Green and ink.** Green means "in order": money is back, a deadline is far away. It is not the colour of the brand's buttons and not of amounts. The primary button is ink. Spending is ink too, because spending is neither good nor bad; above a budget the person set, the track behind the ink turns amber. Colour never stands alone: every status is a word with a dot on a soft background of the same colour.

## Type

One family, **Instrument Sans**: narrow enough for German words, some character in large sizes, open licence, hosted by us so no request goes to a font service. It replaced Schibsted Grotesk in stage 1 after ten families were set side by side with German headlines and amounts. The reason was money: Schibsted's tabular figures widen commas and points, those of Instrument Sans do not. So figures now have equal widths everywhere.

| Name | Size and line | Use |
|---|---|---|
| xs | 13/20 | Labels in charts, notes |
| sm | 14/22 | Secondary text, buttons |
| base | 15/24 | Text |
| lg | 17/24 | Section headings |
| xl | 20/26 | Key figures |
| 2xl | 28/34 | Page heading, the first sentence on phones |
| answer | 40/46 | The first sentence of the overview from 1024 px |
| Landing | 42 to 70 | Headline only |

Weights 400, 500 and 600. Sentence case. No all-caps labels and no coloured single words in headlines. Amounts are aligned to the right.

## Space, shape and depth

- Steps of 4 px. Inside a group 8 to 16, between sections 40.
- Radii: 6 small parts, 10 controls, 16 panels, 22 the sheet, dialogs and the bar on phones. Bigger things have bigger corners.
- Three heights: `lift` for what lies on the page and can be pressed, `raise` for the sheet and what the pointer lifts, `float` for what floats above everything. `key` is the lit upper edge of a filled button. No coloured shadows, no glow.
- Lists stand on the page with dividers between the rows. No white box around them. Hover reaches 12 px over the edges, so the text keeps the line of the headings.
- A frame is only for something you fill in, pick up or that floats: fields, choices, a file, a dialog.
- Bars are 4 to 6 px high with round ends, like the line.
- One primary button per view. The button in the side bar is a secondary one for that reason. An answer sentence has one primary action, everything else beside it is quieter.
- Sample data is announced at the top of the sheet on every page, before the first sentence can be read as a real debt. A single purchase also has a tag beside its title.

## The first sentence

The overview has no heading "Overview". It starts with what needs doing, in ink, and what comes after it in the muted colour. `src/features/insights/answer.ts` builds both from the same rules as the lists.

- Amounts in different currencies are never added up. Then the sentence counts purchases instead.
- If a deadline is not known, the sentence says so. "Nothing is due" appears only when that is known.
- Someone who hides a sentence gets the next one, not a false all-clear.

## The front door of the overview

The overview is one calm screen: our own picture of a front door, the sentence that says what is due on the empty wall, and one sheet with the facts in front of it. By day in the light look, in the evening with the lamp on in the dark one.

- There is nothing to open, turn or drag. Names of figures, rows and the lines at the bottom are plain links. The only choice is the period of the spending.
- The sheet holds three dates, three figures and one line each for the last change and the documents. More belongs on its own page.
- The three lines share one scale (`reachOf`), so today stands in one place. A ring is an estimated day, and the words say so too.
- The light changes once per visit: the sun comes up over the evening picture, or the lamp goes on (`.door`, CSS, 1.5 s, decoration only). The words are readable from the start and never wait for it. Reduced motion shows the finished picture.
- Words on the wall use a darker, or lighter, muted colour (`.door-words`), because shadows run under them.
- On windows lower than 52 rem the first sentence gets smaller (`tall:`, `short:`). If a sentence is still too long, the page grows and scrolls, nothing is covered.

## Motion

| What | How long | When |
|---|---|---|
| Lines draw from the left, points follow | 500 ms, points after 340 | Once per visit of the app |
| The line travels from the list to the order page | 340 ms | Opening and going back |
| Dialog, sheet, menu | 240 to 420 ms in, 140 to 200 out | Opening and closing |
| The marker of the navigation and of a choice slides | 300 ms | Another entry is chosen |
| A button gives way | 150 ms | Pressing |
| Placeholder of a page | appears after 200 ms | Only if the page takes longer |

**On the website** some things may move more, because they show what the product does. They stand in this order on the landing page:

- *The film* (`film.tsx`): the camera drives to a parcel on a doorstep while the page scrolls, it opens and the cards rise. Own renderings, see [film.md](film.md).
- *Words come into focus* (`react-bits/scroll-reveal.tsx`): one sentence, at the pace of reading.
- *A picture opens wide* (`scroll.tsx`) and *the letters of a heading rise* (`react-bits/scroll-float.tsx`). The last button leans towards the mouse (`react-bits/magnet.tsx`).
- GSAP moves the landing page only. The app keeps CSS and React's own transitions. Lenis is for the landing page only: the overview does not scroll.
- *The parcel* (`parcel.tsx`), on the login: CSS 3D without a library. It opens once, turns with the pointer or a finger, and gives out what belongs to a purchase. A button opens and closes it, so nothing depends on dragging. The hidden half of the box is really there: it can be turned all the way round.
- *One purchase in four photos* (`journey.tsx`): the page holds still while a parcel lands, a lorry drives through, the door comes closer and the box stands open. Each photo fills the window with one word, one sentence and two example facts. Nothing to press or drag. With "reduce motion" or without scripts the photos stand below each other.
- *A light follows the mouse* over the evening picture (`lamp.tsx`). Touch screens get it while scrolling.
- *Six notes become one entry* (`gather.tsx`): driven by the scroll position in CSS. While they are scattered they give way to the mouse and can be thrown (`loose.tsx`). Without support, on low screens and with "reduce motion" the finished entry stands there.

Nothing else moves, and nothing loops except loading. One curve for everything: `cubic-bezier(0.22, 1, 0.36, 1)`. Placeholders have the shape of the page that follows, so nothing jumps. With "reduce motion" everything is simply there.

## Photos that fill the window

- `features/way` shows one photo per status, on the deliveries page and on the landing page. Sources and licence: [photos.md](photos.md).
- Lorry, van and parcel are cut out of their photos and stand in the same place again, so they can really move while the ground stays sharp. Only `transform` and `opacity` change, in CSS.
- The picture moves by itself. Nothing in it can be dragged. Lorry and van go on moving slightly, so they have a button that stops them (WCAG 2.2.2).
- The photo stands for a saved status, never for a position. The page says so, and the photo is hidden from screen readers because everything it means is written beside it.
- Words stand on the calm part of the photo. A light photo fades into the colour of the page at the bottom, a road into the dark. In the dark theme the photo is dimmed.
- With "reduce motion" everything stands at its place at once.

### The hourglass

- The returns pages use `features/way` too, with an hourglass (`features/returns/components/hourglass.tsx`). Upper sand: the share of days left, the last day still counts. Lower sand: the days that are over. The numbers stand beside it and are there from the first moment.
- After sending back, all sand is below. Without a known date the glass is empty.
- The sand runs once to its place, then a thin stream goes on. It can be stopped. With "reduce motion" it stands still.
- One photo without sand, its shine and one photo of sand lie above each other. In the dark theme they are inverted, so the glass stays the only bright thing.

## Empty places

An empty list shows an open, empty parcel as a line drawing (`empty-parcel.tsx`), drawn after the rules of the Hairline skill. The flap next to the pointer lifts. It stands only where something can be added and on the pages for wrong addresses, not after a search without results.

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

## The collection of orders

Every purchase shows its real photo in a 4:3 frame. All frames have the same pale ground (`--photo`, light in both themes) and the same margin around the product, so photos from different shops look like one series.

- A picture copied from a shop stands on white. `photo-frame.ts` finds the product, places it in the frame and tints the white. A photo someone took is only made smaller.
- Without a photo the frame shows a plain sign for the kind of product and says "No photo yet". No model, no picture of another product.
- More products of one order lie as small photos in the corner of the first.
- `groups.ts` orders the page: return or refund open, still to come, done. With another order or more than one page the headings are months.
- Every tile has the same three lines. Order number and invoice are in the list view and on the page of the order.
- The receipt is the one printed thing in the app. It comes out of its slot once when the page opens.

The sample orders use nine catalogue photos from Amazon Berkeley Objects (Amazon.com, CC BY 4.0). `scripts/samples/photos.py` makes them, `SampleCredit` names the source. They never stand for something a person bought. Browsers keep them for a year: when they change, use a new folder number in `src/features/samples/photos.ts`.

