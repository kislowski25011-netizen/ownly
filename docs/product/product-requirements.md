# Product requirements

Version 0.1, December 2026. Scope of the first version: [mvp-scope.md](mvp-scope.md). Reasons: [opportunity-analysis.md](../research/opportunity-analysis.md).

## Goal

A person who orders from several shops can see within ten seconds what needs attention: which return is due, which refund is open, which parcel is late. Every purchase keeps its invoice, dates and money in one place.

## How we will know

No numbers exist yet. These are targets for the first 50 test users, chosen by us.

| Question | Measure | Target |
|---|---|---|
| Does it start well? | Saves a first own order within ten minutes of signing up | 60% |
| Does it fit into life? | Saves another order in week three | 30% |
| Does it do its job? | Returns with an open refund that end as "refunded" or "closed" instead of being abandoned | 70% |
| Is it trusted? | Deletes the account in the first week and names privacy as the reason | under 5% |

The first three can be counted in the database without tracking tools. See [analytics](../architecture/stack-decisions.md#analytics).

## Functional requirements

| Area | Must | State |
|---|---|---|
| Account | Sign up, log in, reset password, change profile, export, delete everything | Built |
| Start | Two steps: country and currency, then first order, invoice or sample data | Built |
| Orders | Add, edit, delete, several products, search, filter, sort, share a filter as an address | Built |
| Deadlines | Derive the return date, say where it comes from and that it is estimated | Built |
| Tracking | Several parcels per order, link to the carrier, status by hand, live status where a carrier is connected | Built. DHL needs a key |
| Returns | Choose products and quantity, follow each step, expected and received amount, message to the shop | Built |
| Documents | Upload PDF and images, connect to order and product, search, open, delete | Built |
| Reading invoices | Propose shop, date, products and prices, user confirms | Built. Needs a key and consent |
| Warranty | Statutory, manufacturer and own entries with dates | Built |
| Spending | Month view, categories, monthly and own periods, refunds subtracted, currencies apart | Built |
| Insights | Notices that need action, observations from own data, dismissible | Built, inside Overview |
| Assistant | Answers from own records with links, read only | Built. Works without a model for common questions |
| Reminders outside the app | Email before a return deadline and for a late refund | Built, needs a mail provider |
| German interface | All texts | **Not built.** First item before launch |
| Shared household | Two or more people | **Not built** |

## Quality requirements

- **Truth:** estimated, user-entered and carrier data are always told apart. No simulated tracking events. Sample data carries a label everywhere.
- **Security:** no account can read or change another's data. Checked by the database, not by the interface, and proven by tests.
- **Privacy:** only what a function needs. AI only after consent. No tracking cookies.
- **Accessibility:** WCAG 2.2 AA in both themes, by keyboard and from 320 px.
- **Speed:** largest content visible within 2.5 seconds on a mid-range phone with slow 4G. Measured values: [test report](../operations/testing.md).
- **Money:** whole cents, never decimal fractions, never a sum across currencies.

## Not part of the product now

Payments and plans, mailbox access, price comparison, buying things, bank data, public profiles, native apps.

## Open questions

| Question | Who answers it |
|---|---|
| Do people keep entering orders by hand? | Interviews, then the week three measure |
| Which language and country after Germany? | Traffic on the landing page |
| Is there a plan people would pay for? | Owner, after the interviews |
| Is email forwarding acceptable to people who refuse mailbox access? | Interview question 16 |
