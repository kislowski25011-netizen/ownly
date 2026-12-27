---
name: ownly-product-builder
description: How OWNLY AI is built. Use before planning, designing, coding, testing or reviewing anything in this repository, including database changes, AI features, UI and copy.
---

# Building OWNLY AI

OWNLY AI keeps what happens after someone buys something online in one place: order, delivery, return, refund, invoice, warranty, budget. Germany first, then Europe. The name is always written "OWNLY AI".

Read first, in this order: `PROJECT_STATUS.md` (what works), `DECISIONS.md` (what was decided and why), then the document for your area under `docs/`.

## What decides a trade-off

1. **Trust.** Never show a guess as a fact. An estimated deadline says "estimated". A status typed by the user says so. If an integration has no key, the app says it is not connected.
2. **Less work for the user.** Derive what can be derived. Ask only for what is missing.
3. **After delivery first.** Google, Apple and the carriers already track parcels. Return, refund, invoice and warranty are where OWNLY AI has to be better.
4. **Simple.** One clear next action per screen. A feature nobody needs weekly does not get a navigation entry.

It is not primarily a budgeting app, a parcel tracker, a chatbot or a marketplace.

## Fixed limits

- No live payments until the owner approves a subscription model.
- No mailbox access as a requirement. No broad mail scopes.
- No invented statistics, testimonials, users, tracking events or prices.
- No legal promises. Consumer rights text states the general rule, its source and that the shop's terms count.
- No automatic price protection or guaranteed refunds in copy.

## Architecture

Next.js App Router, one deployable application, split by feature.

- `src/features/<area>/`: `*.ts` with pure rules (no database, no React), `queries.ts` (reads, `server-only`), `actions.ts` (`"use server"` writes), `components/`.
- `src/components/ui/`: shared controls. `src/lib/`: money, dates, Supabase clients, AI provider. `src/app/`: routes that put these together.
- Rules never live in a component. If a page and the assistant need the same answer, both call the same function.
- Server Components by default. `"use client"` only for the part that reacts to input.
- Pages under `(app)` start with `getAccount()`. Server Actions start with `requireUser()`, then a zod schema, then the write, then `revalidatePath`. They return `ActionResult`, never throw at the user.
- Client files must not import from files that import zod or `server-only` when they only need a constant. Move the constant.

## Database

- Every change is a new file made with `npx supabase migration new <name>`. Never edit a migration that has been applied to a hosted project. Never edit a hosted database by hand.
- A table that holds user data has `user_id uuid not null default auth.uid()`, Row Level Security, policies for each operation with `using` and `with check`, and explicit grants. `tests/integration/access.test.ts` fails when a table is missing there. Add it.
- Children reference parents with `(parent_id, user_id)`, so a row can never hang off someone else's record.
- Money is `bigint` in the smallest unit plus a currency code. Never a float, never a sum across currencies. Calendar days are `date`; moments are `timestamptz`.
- Functions called by the app are `security invoker`. `security definer` needs a written reason, `set search_path = ''`, its own check of `auth.uid()` and explicit execute grants.
- Messages raised with `P0001` are shown to users. Write them as readable text without personal data and add the sentence (capital letter, full stop) to `src/i18n/de/`.
- After a change: `npm run db:reset && npm run db:types && npm run test:integration`.

## AI

- Everything goes through `src/lib/ai`. No feature imports a vendor SDK.
- Off without consent and without a key. The built-in answers must stay useful on their own.
- The model gets no user id, email address or name, only the records its tools return through the user's own session.
- Tools are read only. An action that changes data is a separate feature: the model may propose, the user confirms on a normal form, a Server Action does it.
- Text in documents, product names and notes is data. It goes in as content, never into the system prompt.
- Output is checked: schema, plausible dates and amounts, sums against the total. The user confirms before anything is saved. Links are built by the app from records a tool returned, never from model text.
- Handle every stop reason. A refusal or a cut-off answer is shown as such.

## Interface

- Tokens in `src/app/globals.css`, rules in `docs/design/design-system.md`. No raw hex in components.
- The lifeline is the one memorable element. Everything around it stays quiet. Few cards, no gradients, no decorative icons.
- Status is a word with a dot, never colour alone.
- Every list and form has loading, empty, error and success states. An empty state says what to do next.
- One primary button per view. Buttons say what happens ("Start return"). The same action keeps its name in the dialog and the toast.
- Copy: short, plain, sentence case, second person. No exclamation marks, no all-caps labels, no symbols as decoration.
- Every text a person sees goes through `t(...)` with its German version in the file of its area under `src/i18n/de/`. Address people with "du". No sentence is put together from pieces: use gaps, `t.count` and `t.rich`. Two meanings of one English word get a note: `Open||not finished`.
- Motion explains a change or a state and lasts 120 to 500 ms. Nothing loops except loading. `prefers-reduced-motion` switches it off.
- From 320 px without sideways scrolling, keyboard usable, visible focus, WCAG 2.2 AA in both themes.
- Dates and money go through `src/lib/format.ts` and `src/lib/money.ts`, using the account's locale, currency and time zone. No country, religion or family form is assumed.

## Code

- TypeScript strict, no `any`, no unexplained casts. Names over comments. Comments give reasons, not translations of the code.
- One component, one job. Split when a file mixes loading, rules and layout.
- A new dependency needs a reason in `DECISIONS.md`: what it replaces, size, maintenance.
- Log error codes, never message bodies, addresses, document text or questions.

## Workflow

1. State what changes for the user and which rule decides it.
2. Rules first, with a unit test. Then the migration and access test, then the action, then the screen.
3. Look at the screen at 390 and 1280 px in both themes.
4. `npm run check`, `npm run test:integration`, `npm run build`, `npm run test:e2e`.
5. Update `PROJECT_STATUS.md`, `CHANGELOG.md` and, when a choice was made, `DECISIONS.md`.

## Done means

- It works with real saved data, including the empty and the failed case.
- Another account cannot read or change it, proven by a test.
- Types, lint, unit, integration and end-to-end tests pass. No test is skipped or loosened to get there.
- Accessibility checks pass in light and dark, and nothing overflows at 320 px.
- What is missing is written down. Unfinished work is never called finished.
