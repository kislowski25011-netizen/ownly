# Decisions

Newest questions can reopen any of these. "Sure" says how much we know. All made on 26 December 2026.

| Nr | Decision | Instead of | Because | Sure | Look again when |
|---|---|---|---|---|---|
| 1 | Start with the time **after** delivery | Tracking first | Google and Apple take over tracking and leave out returns and refunds | High | Google or Apple add returns in Europe |
| 2 | No mailbox access, not needed for anything | Import from Gmail | Restricted rights, yearly assessment, most common fear in reviews | High | Forwarding is not enough |
| 3 | Germany first, English texts at the start | Both languages at once | One set of texts while the product still changes. Dates, money and rules are German from the start | High | Done on 27 December: 32 |
| 4 | Next.js and Supabase | Separate backend, Firebase | One project, access rules in the database | High | Work in the background grows |
| 5 | The database decides about access. Everything a person does runs with their own rights | Checks in the code | One forgotten check must not show another person's purchases | High | One exception since 27 December: 25 |
| 6 | Return date is calculated, with its reason | Stored | A corrected rule is right everywhere | High | Reminders for very many people |
| 7 | An unknown rule stays unknown | 14 days everywhere | A wrong date costs money and trust | High | |
| 8 | 14 days are assumed only in the EU and EEA | Also UK and Switzerland | Not checked there | Medium | Someone checks them |
| 9 | Amounts in whole cents, currencies never added | Conversion | No reliable rate for the day of each purchase | High | People with several currencies ask |
| 10 | Refunds lower the month of the purchase | The month of the payment | The question is "what did this month's shopping cost" | Medium | Testers are confused |
| 11 | A budget has free dates, the shortest matching one counts | Months plus built-in occasions | Fits holidays, Ramadan, school or anything else without assuming a religion | High | |
| 12 | Assistant works without AI | Only with a key | Useful from the first day, nothing leaves the server | High | |
| 13 | AI off until allowed, reads only | On at the start | Purchases are private. A wrong action costs money | High | |
| 14 | Anthropic Messages API with own loop | Hosted agent, framework | Short loop, tools with the user's rights, conversations in our database | High | Tasks become long |
| 15 | Opus 5.6 as the standard model | A cheaper one | Quality first until it is measured. It means 30 days of storage at the provider | Low | First 50 real questions |
| 16 | Observations inside Overview, no page | "Insights" page from the brief | Read once, then forgotten | Medium | People look for them |
| 17 | No price or plan on the landing page | Prices from the context file | They are not tested and no model is approved | High | The owner decides |
| 18 | Ink and green, one typeface, the lifeline | Three other directions | See the design system | Medium | First tests |
| 19 | CSS and React's own `<ViewTransition>` for motion | Motion, GSAP | Stable since React 19.3 and part of Next.js. Lets the line travel from a list to its order without a library. [One comparison](https://blog.logrocket.com/react-viewtransition-vs-motion-comparing-animation-approaches/) measured 39 kB less script than Motion | High | Dragging |
| 20 | Radix with own look | shadcn/ui | The look would have been replaced anyway | High | |
| 21 | No analytics and no error service yet | Adding them now | Nothing is online. Each one processes data | High | Before the closed test |
| 22 | Shops without a confirmed period show none | Copying lists from the web | Amazon and others differ by product | High | Decided for 29 shops, see [the list](docs/research/return-periods.md) |
| 23 | Households later | Now | Changes every access rule | Medium | Interviews with families |
| 24 | Manual shipping status is marked "entered by you" | Invented steps | No simulated tracking | High | |
| 25 | The reminder job has a server key that skips the access rules, limited in the database to reading what a reminder needs | A second set of rules in SQL | Nobody is signed in when it runs, and the same function as in the app decides what is due. In the tables the key cannot read chats, budgets or logs and cannot change purchases, which a test checks. For accounts and files Supabase allows no such limit, so the key must be guarded | High | More jobs need it |
| 26 | Email reminders are off until chosen, at most one a day, each subject once | On for everyone, weekly repeats | An inbox is not a dashboard | High | Testers miss deadlines |
| 27 | Mail over SMTP with `nodemailer` | The library of one provider | Every provider offers SMTP, and tests use the local mailbox | High | Delivery reports are needed |
| 28 | A month budget is a normal period that covers one month | A second table | One rule decides which budget counts | High | |
| 29 | A changed shop becomes the person's own copy | Editing the shared entry | One person must not change deadlines for others | High | |
| 30 | Categories are suggested from words in the product name | Asking AI for every order | Instant, free, nothing leaves the server. AI adds its own when it reads an invoice. The person sees and can change both | Medium | Many are corrected |
| 31 | Search as a dialog with Ctrl or Cmd and K | A search page | Reachable everywhere, works with the keyboard alone | High | |
| 32 | Own small translation layer (`src/i18n`), the English text is the key | `next-intl` | `next-intl` 4.17 can use the text as the key only in an experimental mode. Ours is about 70 lines, and a missing German text or gap is a type error | High | A third language, or translators who need files |
| 33 | German at `/`, English at `/en`. Inside the app a cookie and the profile decide | `/de/...` in front of every address | Search engines need both public pages, people do not need two addresses for their orders | High | |
| 34 | People are addressed with "du", messages to shops use "Sie" | "Sie" everywhere | The first group is 20 to 40 and orders fashion. A letter to a shop stays polite | Medium | Interviews |
| 35 | Language and country are separate (`en-DE`) | One choice for both | An English speaker in Germany still reads 1.299,00 € | High | |
| 36 | Longer periods are dated rows per shop, the latest applicable date wins | A Christmas rule in the code | No holiday is hardcoded, and an announcement never shortens the normal period | High | Shops with rules per product group |
| 37 | Where a shop counts from the order, the 14-day withdrawal period is the minimum. A person's own rule is never changed | Showing the shop's date only | After a late delivery the app would say "over" too early | Medium | Legal review |
| 38 | Error reports in our own table, without the message | Sentry or another service | A message can contain what someone typed. No further company gets data. Grouped and limited, so nobody can fill it | Medium | More errors than one person can read |
| 39 | Offline there is one page, no purchases are stored on the device | Full offline mode | Shared phones, and logging out has to leave nothing behind | High | Interviews show people need it in the shop |
| 40 | The export is a zip written while it downloads, with `fflate` | Building it completely first, or our own zip code | Only one file in memory at a time. Small, no further dependencies, MIT licence | High | Exports above 4 GB |

## Open

- Vercel or another host. Leaning to Vercel Pro in Frankfurt.
- Stripe or a seller of record, if there is ever a plan. Leaning to a seller of record.
- Mail provider. Any with SMTP works, preferably in the EU.
- Whether OWNLY AI stays the name, after the trademark check.
