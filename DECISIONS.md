# Decisions

Newest questions can reopen any of these. "Sure" says how much we know. All made on 26 December 2026.

| Nr | Decision | Instead of | Because | Sure | Look again when |
|---|---|---|---|---|---|
| 1 | Start with the time **after** delivery | Tracking first | Google and Apple take over tracking and leave out returns and refunds | High | Google or Apple add returns in Europe |
| 2 | No mailbox access, not needed for anything | Import from Gmail | Restricted rights, yearly assessment, most common fear in reviews | High | Forwarding is not enough |
| 3 | Germany first, English texts at the start | Both languages at once | One set of texts while the product still changes. Dates, money and rules are German from the start | Medium | Now: before the closed test |
| 4 | Next.js and Supabase | Separate backend, Firebase | One project, access rules in the database | High | Work in the background grows |
| 5 | The database decides about access, the app has no service key | Checks in the code | One forgotten check must not show another person's purchases | High | |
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
| 19 | CSS for motion | Motion, GSAP | Enough, nothing to download | High | Dragging or shared elements |
| 20 | Radix with own look | shadcn/ui | The look would have been replaced anyway | High | |
| 21 | No analytics and no error service yet | Adding them now | Nothing is online. Each one processes data | High | Before the closed test |
| 22 | Shops without a confirmed period show none | Copying lists from the web | Amazon and others differ by product | High | The check of 30 shops |
| 23 | Households later | Now | Changes every access rule | Medium | Interviews with families |
| 24 | Manual shipping status is marked "entered by you" | Invented steps | No simulated tracking | High | |

## Open

- Vercel or another host. Leaning to Vercel Pro in Frankfurt.
- Stripe or a seller of record, if there is ever a plan. Leaning to a seller of record.
- Mail sender.
- Whether OWNLY AI stays the name, after the trademark check.
