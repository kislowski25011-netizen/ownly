# Stack decisions

Prices and limits were read in December 2026. Sources: [research-sources.md](../research/research-sources.md).

## Framework: Next.js 16 with React 19 and TypeScript

The landing page needs to be fast and found by search engines, the app needs a server that holds the session and the keys. One project does both.

| Alternative | Why not |
|---|---|
| React with Vite and a separate backend | Two deployments, own login handling, no advantage at this size |
| Remix or React Router | Close second. Fewer people and examples together with Supabase |
| SvelteKit | Smaller downloads, but fewer finished accessible controls and fewer people to hire |
| Expo first | Shops, invoices and documents are often on the computer. Weekly use is not proven |

Cost: Next.js changes quickly. The version is fixed and `AGENTS.md` points tools to the documentation inside the package.

## Database, login, files: Supabase

Postgres with access rules in the database is the best fit for private data per person. Login and private files use the same rules.

| Alternative | Why not |
|---|---|
| Neon or RDS with a separate login service | Access rules would have to be built, files are a third service |
| Firebase | No relations. Orders, returns and refunds are relations |
| Own Postgres | Backups, updates and login on our own |

Free: 500 MB database, 1 GB files, but it **pauses after a week without use** and has no backups worth relying on. For real users: Pro from $25 a month with daily backups for seven days. Choose the region **Frankfurt**. It cannot be changed later. Leaving is possible: it is plain Postgres. The login would be the work.

## Hosting

**Recommendation: Vercel Pro**, region Frankfurt (`fra1`), $20 a month per seat. Least work for Next.js and a preview for every change. The free plan is meant for private projects as far as we know. We have not confirmed the exact rule, so read it before going public.

Alternative: any server that runs Node 22 (`npm run build && npm start`). Nothing in the code needs Vercel. Not deployed anywhere yet.

## Styling and controls

Tailwind 4 with own tokens, Radix for dialogs and menus, own components. See [component inventory](../design/component-inventory.md) and [animation](../design/animation-guidelines.md).

## Data in the browser

Server Components, Server Actions and the address bar for filters. No React Query, Redux or Zustand: there is no data in the browser that the server does not know better.

## Checks

zod on every input. Vitest for rules and database access, Playwright with axe for pages. Tests run against a real Postgres, because the access rules are the product's most important promise.

## Payments

**Nothing is integrated.** The owner has to approve a model first.

| Option | For | Against |
|---|---|---|
| Stripe | Best documentation, SEPA, customer portal, German invoices | We owe the tax work in every country |
| Paddle or Lemon Squeezy | They sell in their own name and handle VAT in the EU | Higher fee, less control |
| App stores | Only relevant with native apps | Fee and rules |

**Leaning:** a seller of record (Paddle type) for one person selling a small subscription in many EU countries, Stripe if there is a tax adviser anyway. Fees were not compared in detail. Do that when the decision is due.

## Analytics

None is built in. The first questions (first order, order in week three) can be answered by counting in the database without watching anyone.

If page statistics are needed: **Plausible or Umami**, which are made to work without cookies and can be hosted in the EU. **PostHog** (EU hosting) if funnels are needed later, then with consent. **Not Google Analytics**: more than needed, and a consent banner on the first page of a product that is about trust. Whether a tool really needs no consent is a legal question.

## Error reports

Our own table, filled by `src/instrumentation.ts` on the server and `src/features/errors/watch.tsx` in the browser. A report has the kind of error, the page without ids and the position in our code. The message is never sent, because it can contain what someone typed. How to read them: [deployment](../operations/deployment.md#error-reports).

**Sentry** with EU data location would add grouping across releases and alerts by email. Worth it once more errors come in than one person reads.

## Email

Supabase sends only a few test mails an hour. A real sender is needed for confirmation, reset and reminders. Candidates: Resend, Postmark, Brevo (EU company). Not compared in detail. The app sends over SMTP, so each of them works.
