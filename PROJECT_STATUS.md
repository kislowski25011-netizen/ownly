# Project status

As of 27 December 2026.

## Phase

The foundation (phases 0 to 11 of the brief) is built and tested locally. Next is phase 12, going online, which needs decisions and accounts from the owner.

## Works, with saved data

| Area | What |
|---|---|
| Languages | German and English everywhere, also in emails, sample data and error messages. Switch in the footer and in Settings |
| Landing page | Movable example that uses the app's real rules, questions, waiting list, privacy draft |
| Account | Sign up, log in, log out, forgotten password, profile, theme, export, deletion |
| First steps | Country and currency, then order, invoice or labelled sample data |
| Overview | What needs attention, parcels, last purchases, all open return dates, new documents, budget, observations |
| Search | Orders, documents and pages from anywhere, Ctrl or Cmd and K |
| Orders | Several products, suggested categories, search, filters, sorting, editing, deleting, own rules for a shop |
| Deliveries | Several parcels, status by hand, history, link to the carrier |
| Returns | Return date with reason, periods of 29 shops from their own pages with link and exceptions, announced Christmas extensions, choice of products, steps, refund, message to the shop in German and English |
| Documents | Upload, preview, search, connection to order and product |
| Warranties | Statutory, manufacturer's, own |
| Spending | Months, categories, refunds subtracted, currencies apart, a usual monthly budget, different amounts for single months up to a year ahead, own periods |
| Ask OWNLY | Eight kinds of question in German and English without AI |

## Built, but not tried with the real service

| What | Missing |
|---|---|
| Free questions to the AI | `ANTHROPIC_API_KEY` |
| Reading invoices | `ANTHROPIC_API_KEY` |
| Live DHL status | `DHL_API_KEY` |
| Email reminders | A mail provider and a scheduler. Tested completely with a local mailbox |
| Checks on GitHub | A repository |

## Not built

Forwarding emails, mailbox connection, households, price watching, payments, error reports, page statistics. Reasons and order: [ROADMAP.md](ROADMAP.md).

## Checks

116 unit tests, 85 database tests, 31 browser tests, types, lint, the search for unused code and the production build pass. Details and what was not tested: [docs/operations/testing.md](docs/operations/testing.md).

## Known problems

No known bug that breaks a function. Limits: [known-limitations.md](docs/operations/known-limitations.md). Security gaps: [security-model.md](docs/security/security-model.md#known-gaps).

## Waiting for the owner

1. GitHub repository
2. Supabase project in Frankfurt and a host
3. Anthropic key with a monthly limit, if AI should be tried
4. Operator's details and a legal review before real people use it
5. Check of the name OWNLY as trademark and domain
6. The interviews. Nobody outside has confirmed the problem yet

## Next steps

1. Error reports without content, installable app, export with files. None of them needs an account
2. Going online, as soon as the accounts above exist
3. 20 interviews, at the same time as 1 and 2
