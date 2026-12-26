# Scope of the first version

## The one thing it has to prove

People who return things use OWNLY AI to follow a purchase from delivery to refund, and come back for the next one.

## In

1. Order with products, shop, price, dates
2. Return deadline with its reason
3. Return with steps, amount and message to the shop
4. Refund expected and received
5. Documents connected to purchases, warranties
6. Overview of what needs attention
7. Spending with refunds, monthly and own budget periods
8. Parcels with a link to the carrier
9. Assistant that answers from saved records
10. Export and deletion

## Out, and when to look again

| Not included | Why | Look again when |
|---|---|---|
| Reading mailboxes | Needs restricted access and a yearly security assessment. It is also the most common fear in reviews | Forwarding is in use and people ask for more |
| Forwarding emails | Needs a mail domain, a receiving service and abuse protection | Interviews show that typing is the reason people stop. Next in line |
| Email reminders | Needs a mail provider, a scheduler and an unsubscribe path. The biggest gap in daily use | Before the public launch |
| Households | Changes who may see what in every table | The Brandt persona is confirmed |
| Price watching | No reliable data source. Shops rarely promise a refund of the difference | See [price intelligence](../architecture/integrations.md#price-intelligence) |
| Payments | The owner has not approved a model | Evidence that someone would pay |
| Native apps | The web app works on phones. Two code bases slow learning | Weekly use is proven |
| More carriers live | Every aggregator costs money per parcel | There is income |

## Compared with the brief

Everything from the brief's list of screens exists except these deliberate changes:

- **Insights** has no page of its own. A page of observations is opened once. The notices and insights sit in Overview, where they are seen.
- **Settings** is in the account menu, since it is used rarely.
- **Subscription** has no page because there is no plan.
