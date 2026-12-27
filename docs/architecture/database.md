# Database

Postgres through Supabase. The migrations in `supabase/migrations` are the truth, this file explains them.

```mermaid
erDiagram
  profiles ||--|| user_preferences : has
  retailers ||--o{ orders : from
  orders ||--|{ order_items : contains
  spending_categories |o--o{ order_items : sorts
  orders ||--o{ shipments : "arrives in"
  shipments ||--o{ shipment_events : reports
  orders ||--o{ returns : "goes back in"
  returns ||--|{ return_items : contains
  order_items ||--o{ return_items : "part of"
  returns ||--o{ return_events : history
  returns ||--|| refunds : expects
  orders |o--o{ documents : proves
  orders ||--o{ warranties : covered
  ai_conversations ||--o{ ai_messages : contains
```

Also: `budgets`, `dismissed_notices`, `ai_usage` (counts, no content), `audit_log` (what kind of record was deleted and when, no content), `waitlist`, and `private.rate_limits`, which the interface cannot reach.

## Conventions

| Topic | Rule | Why |
|---|---|---|
| Money | `bigint` in the smallest unit, plus currency | Decimal fractions lose cents |
| Days | `date` for order, delivery, deadline | A deadline is a day where the person lives, not a moment |
| Moments | `timestamptz` | |
| Ownership | `user_id` in every personal table, also in children | The access rule is one comparison and needs no join |
| Relations | Children point to `(id, user_id)` of the parent | A row can never belong to someone else's order, even with a mistake in the code |
| Fixed lists | `text` with `check` | Easier to extend than an enum type |
| Text | Every column has a maximum length | Protects against abuse |
| Changes | `updated_at` by trigger | |

## Access

- Row Level Security on every table in `public`. Rules per operation, with `using` and `with check`.
- New tables are not reachable by default (`auto_expose_new_tables: false`). Each needs an explicit grant.
- History and audit tables can be read by their owner and written only by triggers.
- The profile can be changed only in the columns meant for it.
- Shared shops, their longer periods and categories can be read by everyone signed in and changed by nobody. Visitors can read the shared shops as well, for the public check. Own shops are private.
- Foreign keys ignore Row Level Security, so a trigger checks that an order uses a shared shop or one's own.

## Functions

| Function | Runs as | Does |
|---|---|---|
| `save_order` | the user | Order, products and shop in one step |
| `create_return`, `advance_return` | the user | Return with products and refund. Next step with date and amount |
| `record_refund`, `add_credit` | the user | Money in parts or corrected. Money back without a return |
| `search_orders`, `search_documents` | the user | Every word has to occur somewhere. Filter, sort, page |
| `take_ai_call` | owner | Counts one AI call per day, for the person and for everybody |
| `my_file_paths` | the user | All files of the person, also those without an entry |
| `return_transition_allowed` | the user | Which step may follow. A test compares it with the TypeScript version |
| `consume_rate_limit` | owner | Counts per hour. Always for the signed-in person |
| `report_error` | owner | Adds or counts an error in `private.error_reports`. Accepts only text that looks like code, at most 500 different errors, deletes after 90 days |
| `join_waitlist` | owner | Adds an address. Never reveals whether it was there |
| `delete_my_account` | owner | Deletes the signed-in account once its files are gone. Rows follow by cascade |

"Owner" means `security definer`: the function may do more than the caller. Each checks the caller itself, has an empty search path and explicit rights.

## Rules the database enforces itself

- A return can only take the allowed steps.
- No more can go back than was bought, over all open returns. An order edit cannot go below that either.
- Products in a return cannot be removed from the order.
- The currency is fixed once a refund is expected.
- The same form saved twice is one order, one credit.
- At most 500 files and 100 MB per person, and a ceiling of rows per table.
- A changed order is only saved if nobody changed it in between.
- One monthly budget, one budget per period with the same dates.
- A file path must start with the owner's id.

## Changing it

```bash
npx supabase migration new what_changes   # write the SQL there
npm run db:reset && npm run db:types
npm run test:integration
```

Migrations only go forward. A file that was applied to the hosted project is never edited.

## Reference data

29 shared shops have a return period read on their own page, with address (`return_policy_url`), day (`policy_checked_on`) and the most important exception (`policy_note`). Two have an unconfirmed one (`policy_source`), eight have none. The list with reasons: [return periods](../research/return-periods.md). Every date stays marked as estimated.

Longer periods for a limited time are rows in `retailer_special_periods`: which date counts, from, to, and either a last day or a number of days. The app takes the latest of normal period, longer period and 14-day withdrawal period. New or changed terms come with a migration. A note needs its German text in `src/i18n/de/`, which a test checks.

## Not built, but considered

- **Products as an entity of their own** (serial number, one device over several orders). Useful for warranty and price data. Today a product is a line in an order.
- **Households.** Needs `household_id` next to `user_id` and new rules in every table. The one comparison per rule makes this change mechanical, not small.
