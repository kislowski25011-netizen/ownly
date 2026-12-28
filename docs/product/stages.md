# Work in stages

Since 27 December 2026 the owner releases the work stage by stage. This file says where we are. It is read at the start of every session.

## Rules

- One stage at a time. When it is done: report, stop, wait for the owner's explicit okay. "Go on with the next stage" releases exactly one.
- No preparation for a later stage, also not "on the side". A problem that belongs to another stage is written down here.
- "Keep working" without a name continues the current stage.
- No new skill, package or repository without the owner's choice. Candidates are proposed with link, benefit, risks and steps.
- No changes to real accounts, cloud services or live data unless the owner asks for them.
- White or very light is the standard look. The product name stays OWNLY AI. AFTERBUY appears nowhere in the project.

## Status

| Stage | State |
|---|---|
| 0 Inventory | **Done, 27 December 2026** |
| 1 Design basis and frame | **Done, 27 December 2026**, second round for the landing page after the owner's reference video, waits for the owner to look at it |
| 2 Overview | **Done, 27 December 2026**, waits for the owner to look at it |
| 3 Orders | **Done, 28 December 2026**, accepted by the owner the same day. Then released and built: orders from emails, waits for a receiving service |
| 4 Deliveries | Finished 28 December 2026, waiting for the owner. No live status: no carrier is connected |
| 5 Returns and refunds | Finished 28 December 2026, waiting for the owner. No shop is connected: every status comes from the person or from a mail they accepted |
| 6 Documents | Not started |
| 7 Spending | Not started |
| 8 Ask OWNLY AI | Not started |
| 9 Further areas, each one released on its own | Not started |
| 10 Final polish | Not started |

Stage 1 changed colours, type, depth, motion, the frame of the app, all shared controls, empty and loading states, the landing page, the login and the first steps. It solved three findings below: the sample note (now on top of every page), the light start, and the weak menu and empty wide screens. The areas themselves keep their content and order until their own stage.

Stage 2 made the overview one screen that does not scroll on a computer: a picture of the front door, one sentence that says what is due, and a sheet with what ends when, deliveries, money to come back, spending, the last change and documents. A first attempt with 3D parcels was withdrawn because the owner found it too interactive.

Functions exist in most areas already. A stage counts as done only when the owner has seen it.

## Findings of stage 0

Nothing was repaired in stage 0, on purpose. The full report in German is a separate document: https://claude.ai/artifact/2icreGNqtHFBs8syPcj9yE

| Finding | Where | Stage |
|---|---|---|
| "Welche Rücksendungen sind noch offen?" lists undelivered orders, because the word contains "sendung" | `src/features/assistant/builtin.ts`, `in_transit` | 8 |
| Answers name only the first product of an order and do not say that there are more (`products[0]`) | same file | 8 |
| Earlier questions stick out by 31 px at 1024 and 1280 px, once there are long ones | `src/app/(app)/assistant/page.tsx` | 8 |
| "Which deadline comes next?" is not understood | `builtin.ts` | 8 |
| No product pictures: no column, no placeholder | `order_items`, all lists | 3 |
| Order number not in the list, cannot be copied with one click | orders | 3 |
| The sample note stands at the bottom of the overview and the lists, below a first sentence that reads like a real debt | `src/features/samples/note.tsx` | 1, 2 |
| "Money expected since" does not say that the day is 14 days after sending (`REFUND_CHECK_DAYS`) | overview | 2 |
| No choice of period, new documents or latest changes on the overview | overview | 2 |
| The theme follows the device instead of starting light | `src/app/layout.tsx`, `globals.css` | 1 |
| The active menu entry is weak, wide screens stay empty, everything is a line of text on grey | frame | 1 |
| Time of the last change is only in the parcel's history | deliveries | 4 |
| No filter by shop or period, no amount in the list | documents | 6 |
| Amounts only appear on hover, on focus or in the table. No comparison, no spending per shop | spending | 7 |
| Warranties are hidden below the documents | documents | 9 |

Checked on a local copy with the same code as online: every main area with sample data and empty, at 1280 and 390 px, in German and light; 90 clicks and 77 internal links without a dead one; ten questions to the assistant. Not pressed this time: deleting the account, logging out, removing the sample data.
