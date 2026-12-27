# Tests

## What runs

| Layer | Command | Count | Checks |
|---|---|---|---|
| Types, lint, format | `npm run typecheck`, `lint`, `format` | | |
| Unit | `npm test` | 365 | Rights and deadlines with weekends and holidays, reading invoices, letters to shops, money, dates, categories, reminder emails, return date, steps, lifeline, budget, notices, reading documents, carriers, AI provider, assistant, choice of language, German texts have the same gaps as the English ones |
| Database | `npm run test:integration` | 121 | Access for two accounts in every table and in storage, what the server key may do, reminders for three people, workflows, limits, deletion |
| Journeys and pages | `npm run test:e2e` | 78 | See below |

The database tests refuse to run against anything but a local database.

**In the browser:** adding an order with four answers, from an invoice and from pasted text, drafts, double clicks and lost connections, everything after delivery, an ended session, another person on an open page, the public return date check, sign up to refund, forgotten password, upload, budget period, budgets by month, shop rules, a reminder email from sending to unsubscribing, search with the keyboard, assistant, search, a foreign address, landing page and waiting list. A German visitor from the start page to the first answer, both start addresses, and that the language switch never leads to another site. Every page in light and dark with axe (WCAG 2.2 AA and best practice), at nine widths in both languages, on the phone through the bottom bar, touch targets, reduced motion, no console errors.

`.github/workflows/ci.yml` runs all of it for every pull request and every change on `main`, except changes of documents only. The first run on 27 December 2026 passed in about six minutes. Private repositories have a monthly limit of free minutes.

## Problems these tests found, all fixed

- An order edit could lower a quantity below what was already going back.
- The currency of an order could change while a refund was expected.
- Forms emptied themselves after a wrong password.
- The deliveries page was 9 px too wide at 320 px.
- The day of a document was counted in London time.
- Two unnamed page areas confused screen readers, and the logo stood outside of any area.
- On phones, inputs were 15 px, which makes iOS zoom in.

## Speed

Measured on 26 December 2026 with the production build on the development machine, Chromium, 390 px, four times slower processor, 1.6 Mbit/s and 150 ms delay. One run each, so read them as a rough picture. The server was local, a hosted one adds its own time.

| Page | First content | Largest content | Layout shift | Blocked | Scripts |
|---|---|---|---|---|---|
| Landing page | 0.6 s | 0.6 s | 0.04 | 0.4 s | 187 kB |
| Login | 0.5 s | 0.5 s | 0 | 0.1 s | 187 kB |
| Overview | 0.5 s | 0.9 s | 0 | 0.1 s | 219 kB |
| Orders | 0.5 s | 0.9 s | 0 | 0.2 s | 219 kB |
| Spending | 0.6 s | 1.9 s | 0 | 0.2 s | 218 kB |
| Ask OWNLY | 0.5 s | 0.8 s | 0 | 0.1 s | 220 kB |

Google's limits for "good" are 2.5 s for the largest content and 0.1 for shift. Most of the scripts are React and Next.js. The German texts were added after this measurement. Scripts measured again with them: landing page 192 kB, login 188 kB, orders 233 kB.

## Not tested

- The real Anthropic and DHL services. There are no keys.
- Safari, Firefox and real phones, including installing the app there. A test only plays the browser's offer to install.
- Screen readers by hand. axe finds only a part of all problems.
- Many users at once, and accounts with thousands of orders.
- The app on a host: mail delivery, HTTPS, backups. After the first eight migrations the hosted database had the same structure and rights as the local one, compared by a fingerprint. The five newer ones are not applied there yet.
- Real invoices. The tests use invoices we wrote ourselves.

The speed was measured before the second version and has to be measured again on the host.
