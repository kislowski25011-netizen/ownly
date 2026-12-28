# Project status

As of 28 December 2026.

## Phase

The app is online at https://ownly-ai.vercel.app for the owner only (Vercel, free plan, functions in Frankfurt). Everyone else is sent to the Vercel login. The database is in Frankfurt as well (Supabase, free plan). A push to `main` is meant to update the app.

The owner releases further work stage by stage. Stages 0 (inventory) to 5 (returns and refunds) are done, so is taking in orders by email. Stage 5 waits for the owner to look at it, stage 6 (documents) for an okay: [docs/product/stages.md](docs/product/stages.md).

## Works, with saved data

| Area | What |
|---|---|
| Languages | German and English everywhere, also in emails, sample data and error messages |
| Public website | Landing page with a film that follows the scrolling, one purchase in four photos that fill the window, notes to throw, a movable delivery day, return date check without an account, one page for each of 29 shops with its source, legal pages that name what is still missing |
| Account | Sign up, log in, log out, forgotten password, profile, theme, export of everything, deletion with all files. When a session ends, the login opens on top of the page and typed text stays |
| First steps | Country and currency, then order, invoice or labelled sample data |
| Adding an order | Four questions: shop, arrived, what, paid. Everything else is optional. Drafts stay on the device for seven days |
| Reading invoices | PDF or pasted text, read on the device without AI and only filled in where it is certain |
| Overview | One calm screen: a sentence that says what is due with the way to do it, in front of our own picture of a front door. Below it what ends when, deliveries on the way, money to come back, spending for 1, 3, 6 or 12 months, the last change and missing invoices |
| Orders | Pictures or list, grouped by what is left to do, own photo for every product (from the order email by itself, loaded through the link to the product, pasted, dropped or chosen), order number copied and invoice opened from the list, sorting by date and amount, everything at a glance on the order page, "What can I do now?" on every order, search by words, filters, unknown prices and dates stay marked as unknown |
| Something is wrong | Send back, broken, never arrived, wrong amount. Each with the next step and a message to the shop |
| Returns | A photo of an hourglass over the whole window: the sand is the share of days left, the sentence says until when. Each date names its kind and source. Date with reason, periods of 29 shops with link and exceptions, announced Christmas extensions, partial refunds, corrections, money without a return, six messages in German and English, calendar file |
| Rights | Estimated rights when something breaks, with the source and the word "estimated" |
| Deliveries | A real photo of the saved status over the whole window, moving by itself, with the date as a big sentence. For each delivery: whether its day is confirmed, estimated or not available, delay, old status marked, facts, history with sources, status by hand, link to the carrier. No live status: no carrier is connected |
| Documents | Upload up to 10 MB, preview, search, connection to order |
| Spending | Months, categories, refunds subtracted, currencies apart, budgets per month or period |
| Ask OWNLY | Eight kinds of question in German and English without AI |
| On the device | Can be installed, own page without a connection, no purchases stored except an unfinished form |

## Built, but not tried with the real service

| What | Missing |
|---|---|
| Free questions to the AI, reading photos of invoices | `ANTHROPIC_API_KEY` |
| Live DHL status | `DHL_API_KEY` |
| Sending messages to shops from the app | A mail provider: `SMTP_URL` and `MAIL_FROM`. Tested completely with a local mailbox. Until then the finished message opens in the person's own email program, with the address of 19 shops filled in |
| Orders from emails: a personal address, a rule in the mailbox passes on order mails, one press accepts them | A receiving service, `MAIL_IN_ADDRESS`, `MAIL_IN_SECRET` and a way through the Vercel protection, see [deployment](docs/operations/deployment.md#2-hosting). Tested completely on a local copy. The reading was also tried with ten real orders of the owner at H&M (16 PDFs, the text of the mails). A first real mail, forwarded by hand, came through the service on 28 December 2026. A filter in Gmail passed on a test mail the same day |
| Email reminders | A mail provider and three more variables. Tested completely with a local mailbox |

## Not built

Mailbox connection, households, price watching, payments, page statistics, tracking a repair, a message after a rejected return. Reasons and order: [ROADMAP.md](ROADMAP.md).

## Checks

491 unit tests, 146 database tests, 106 browser tests, types, lint, the search for unused code and the production build pass. Details and what was not tested: [docs/operations/testing.md](docs/operations/testing.md).

Six independent reviews (product, design, texts, rules and law, code and security, data) led to this version, and a seventh checked the result. All its eleven findings are fixed.

## Known problems

The answers of the assistant without AI have two known mistakes, see [stages](docs/product/stages.md#findings-of-stage-0). Limits: [known-limitations.md](docs/operations/known-limitations.md). Security gaps: [security-model.md](docs/security/security-model.md#known-gaps).

## Waiting for the owner

1. Settings in Supabase that only the owner can change, see [deployment](docs/operations/deployment.md#1-supabase)
2. Receiving service for order emails and the approval of the way through the Vercel protection
3. Mail provider, otherwise nobody outside the Supabase team gets a confirmation email
4. Anthropic key with a monthly limit, if AI should be tried
5. Operator's details and a legal review before real people use it
6. Check of the name OWNLY as trademark and domain
7. The interviews. Nobody outside has confirmed the problem yet

## Next steps

1. The owner signs up and tries it, then a closed test
2. 20 interviews, at the same time
