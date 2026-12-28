# Security

## What is protected against what

| Risk | Protection | Proof |
|---|---|---|
| Someone reads or changes another account's purchases | Access rules in the database for every table, checked with the caller's session | `integration/access`: two accounts, every table, every operation |
| A mistake in the code links records of two people | Relations include the owner | same |
| Someone opens another person's invoice | Private storage, folder per person, links valid for a short time | same |
| A stolen server key | One key skips the access rules, for the reminder job only. The database limits it: it reads purchases and returns, but no chats, budgets or logs, and in the tables it changes nothing but the reminder setting. See the first known gap | `tests/integration/reminders.test.ts` |
| Someone starts the job or stops another person's emails | The job needs a secret, the link in an email is signed for one person and can only switch off | `tests/e2e/planning.spec.ts`, `tests/unit/reminders.test.ts` |
| Someone uses the app to send mail to strangers | Fixed letters written by the server from saved records (free text only for name, address and defect), only for a confirmed email address, not for sample data, ten a day per person and 200 for everybody, a copy to the person each time | `integration/shop-messages`, `e2e/after-delivery` |
| Someone sends invented or hostile mails to a personal address | The route needs a secret, the address has 24 random characters and can be replaced. Text is data, no link is opened, the sender is shown, nothing becomes an order without a press. A PDF is read without running anything in it, up to 400 KB, 5 MB waiting. 60 an hour, 100 waiting | `unit/mail`, `integration/mail-import`, `e2e/mail-import` |
| Someone uses the photo link to reach our own network or to overload the server | Only https, real names and the usual port. Every address behind a name must be public, the connection uses the checked address, each redirect is checked again. Four redirects, 12 seconds, 4 MB after unpacking, 30 an hour. Only a picture comes back, recognised by its content | `unit/shop-picture`, `e2e/order-collection` |
| A file that pretends to be an invoice | Type is read from the content. PDF, PNG, JPEG, WebP up to 10 MB. SVG and HTML are refused | `unit/documents-tracking`, `e2e/journeys` |
| Text in documents that gives orders to the AI | Read-only tools, answers as plain text, no tools when reading documents | `unit/assistant` |
| Another website sends requests with the user's cookie | Server Actions compare the origin, the assistant route does the same | `e2e/journeys` |
| A stolen session through a script | Session cookies are closed to scripts | `e2e/platform` |
| Being sent to a foreign page after login | Only addresses inside the site | `unit/dates-money` |
| Guessing passwords | Limits of Supabase Auth, at least 10 characters, one message for wrong email and wrong password | Settings in `supabase/config.jsonc` |
| Mass use of paid functions | Limits per day for one person and for everybody, counted in the database before the call | `integration` |
| One account fills the disk for everybody | At most 500 files and 100 MB, and a number of rows per table far above real use | `integration` |
| Someone else logs in on a page that was left open | The page is loaded anew for the second person | `e2e/platform` |
| Private data in logs and error reports | Only error codes are logged. Reports have no message, no ids and no person, checked in the browser, on the server and in the database | unit/errors, integration/errors, e2e/device |
| Purchases left on a shared device | The service worker stores pages without data. An unfinished order form is deleted after seven days and on logging out | e2e/device, e2e/adding |
| Injected scripts | React escapes output, no HTML from users, Content Security Policy with a new nonce for every page | `e2e/platform` |

## Rules

1. The interface never decides who may do something.
2. Input is checked on the server, always, also when the browser already did.
3. Secrets are read only in files marked `server-only`. A variable that starts with `NEXT_PUBLIC_` is public.
4. New tables: access rules, grants and a test in the same change.
5. A function with extra rights needs a reason in writing.

## Known gaps

**The server key is powerful outside the tables.** Supabase lets every such key manage accounts and open all uploaded files, and our limits cannot change that. The job needs it to look up the email address. Whoever has it could read purchases and files of all people and delete accounts. Keep it only in the host's secret settings, never in a preview environment with live data, and change it at once if it may have leaked.

| Gap | Weight | Plan |
|---|---|---|
| No confirmation of the email address in the local settings | **High before launch** | The owner switches it on in the hosted project, together with a real mail sender |
| Product names and the order number are typed by the person and stand in a message to a shop. The address can be typed too | Low while closed, **medium after launch** | Confirmation of the email address on, watch the numbers |
| The operator can technically see saved purchases and waiting facts and invoices from emails in the database, though not the mails themselves | Medium | Few people with access, a record of access. Encrypting per person would switch off search and reminders |
| The sender of a forwarded mail is shown but not proven, so a well-made fake can propose an order | Low | Nothing is saved without a press |
| No second factor | Medium | Supabase supports it. After launch |
| Uploaded files are not checked for malware | Medium | They are only shown to their owner. Needed before sharing exists |
| Signup says when an address already has an account | Low | Goes away when confirmation is on |
| A deleted account's access token stays valid for up to an hour | Low | It finds no rows and cannot create any, because the user no longer exists |
| Error reports are collected, but nobody is alerted | Medium | Look once a week, later an alert, see [stack decisions](../architecture/stack-decisions.md#error-reports) |
| The waiting list has a limit for everyone together, not per visitor | Low | Limit at the hosting provider |
| No outside security review | Medium | Before the first paying customer |

## If something happens

1. Stop: switch the site to maintenance at the host, rotate keys in Supabase and Anthropic.
2. Find out: logs in Supabase (login, database) and at the host.
3. Report: a data breach that is a risk for people has to be reported to the data protection authority within 72 hours (Art. 33 GDPR). The responsible authority depends on the seat of the operator.
4. Write down what happened, also when no report is needed.
