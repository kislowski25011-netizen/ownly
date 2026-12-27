# Architecture

One Next.js application and one Supabase project. No separate backend, no queue, no microservices: one person can understand, run and deploy it. The parts are kept apart in the code so that one can be moved out when there is a reason.

```mermaid
flowchart LR
  B[Browser] -->|pages, Server Actions| N[Next.js server]
  N -->|user's session| D[(Postgres with RLS)]
  N -->|user's session| S[(Private file storage)]
  N -->|sign in| A[Supabase Auth]
  N -.->|after consent| AI[Anthropic]
  N -.->|with a key| C[DHL tracking]
```

Dotted lines are optional. Without them the app works, and it says what is missing.

## Request

1. `src/proxy.ts` renews the session and sends people without one to the login. This is comfort, not protection.
2. The page or action asks for the user again (`requireUser`, `getAccount`).
3. Input is checked with zod on the server.
4. Queries run **with the user's own session**. The database decides which rows exist for this person. The only exception is the reminder job, see below.
5. Writes that touch several tables run in one database function, so they happen completely or not at all.

## The reminder job

`GET /api/jobs/reminders` is called once a day by the host's scheduler (`vercel.json`) and needs `CRON_SECRET`. For each person who switched emails on it loads orders and returns, builds the same notices as the overview, leaves out what was dismissed or already sent, and sends one email. Before sending it stores the subject in `sent_reminders`; if two runs overlap, only one gets the row. If sending fails, the row is removed and the next run tries again.

It uses `src/lib/supabase/service.ts`, which skips the access rules. Therefore every query names the person, ESLint forbids the import anywhere else, and the database gives the key only what the job needs.

## Languages

`src/i18n/de/` holds every German text under its English one, one file per area. Components ask `useT()`, server code `getT()` or `account.t`. TypeScript refuses a text without a German version and a missing gap such as `{shop}`. Texts that only exist while running, like category names from the database or error messages, go through `t.known`, which falls back to the text itself.

Server Actions answer with the English text and its values, the browser translates. The language is chosen in this order: address (`/en`), cookie, browser. After signing in the profile sets the cookie, so a new device is right too. The profile stores it as `language-country`, for example `en-DE`: the language decides the words, the country how amounts are written.

## Folders

| Folder | Holds | May use |
|---|---|---|
| `src/app` | Routes | everything |
| `src/features/<area>` | Rules, reads, writes and components of one area | `lib`, `components/ui`, rules of other areas |
| `src/components/ui` | Controls without knowledge of the product | `lib` |
| `src/i18n` | Languages and texts | nothing above |
| `src/lib` | Money, dates, database clients, AI provider | nothing above |
| `supabase` | Tables, access rules, functions | |

Within a feature: **rules** are plain functions without database or React, for example `returns/lifecycle.ts`. They are used by pages, by the assistant and by the landing page example. That is why the demo on the landing page cannot say something the app does not.

## Areas

| Area | Responsible for | Grows into |
|---|---|---|
| account, auth, settings | Person, session, consent | Households |
| orders | Purchases, the lifeline | Import sources |
| tracking | Parcels, carrier interface | More carriers |
| returns | Return date, steps, refund | Rules per shop |
| documents | Files, reading, warranty | Other document types |
| spending | Totals and budgets | Forecast |
| insights, overview | What needs attention | The emails use the same function |
| assistant | Questions | Proposals the user confirms |
| marketing | Landing page, waiting list | |

## Decisions with a cost

- **Return dates are calculated when shown, not stored.** A corrected shop rule is right everywhere at once. Cost: the database cannot sort by them, so the app loads the open orders of one person, which are few.
- **Notices are calculated too.** Only "dismissed" is stored.
- **Lists are limited.** Orders are paged in the database. Spending reads only the months it shows.
- **Everything about a person is rendered on request.** Only public pages are static.

## When it stops being enough

| Sign | Next step |
|---|---|
| Emails at fixed times | A scheduled job (Supabase Cron calling one protected route) and a mail provider |
| Forwarded emails | A receiving service writes into an import table. A worker reads it. The user confirms |
| Many parcels to refresh | A queue in Postgres before anything new is added |
| People with thousands of orders | Store the calculated return date with the version of the rule |

## Related

[Database](database.md), [stack decisions](stack-decisions.md), [AI](ai.md), [integrations](integrations.md), [security](../security/security-model.md)
