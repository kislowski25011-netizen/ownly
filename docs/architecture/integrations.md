# Integrations

State: **none is live.** DHL is written and tested with recorded answers but has no key.

## Carriers

| Carrier | Today | Way to live status |
|---|---|---|
| DHL | Link and manual status. Code for live status is ready | Free key from developer.dhl.com, 250 calls a day to start, more on request |
| Hermes, DPD, GLS, UPS, FedEx | Link and manual status | Own contracts, or an aggregator |
| Austrian Post, Swiss Post, others | "Other carrier", manual status | Add the link first |
| Amazon | Name only | No public interface for private buyers |

`tracking/provider.ts` defines one function: number in, status and events out, or a reason why not. A failed call never changes a status. Status words from a carrier are mapped to our own six. Unknown words are not guessed.

Aggregators compared: AfterShip from $35 a month, TrackingMore from $9, Ship24 with ten parcels free. **Decision:** none before there is income. The link to the carrier is free and always right.

## Messages to shops

One button sends the letter over the same mail provider as the reminders. `start_shop_message` notes it and checks owner and limits, then the mail leaves, then `finish_shop_message` notes the result. If it stays unclear whether the mail arrived, the note stays at "sending" and the person is told to look for the copy. Addresses are columns of `retailers` with source and day.

## Import from email, in five stages

| Stage | What | State |
|---|---|---|
| 1 | Type it in | Built |
| 2 | Upload an invoice and let it be read | Built, needs a key |
| 3 | Forward a confirmation to a personal address | Next. Design below |
| 4 | Connect a mailbox, only with narrow permission | Not before stage 3 has shown demand |
| 5 | Automatic updates | Follows from 4 |

### Stage 3: forwarding

A person gets an address such as `k7f2…@in.<domain>`. They forward a mail or set a rule in their mailbox. We receive only what they send.

- A receiving service (Postmark, Resend, Mailgun or Cloudflare Email Routing) passes the mail to one protected route.
- The mail is stored as an import with a deletion date, read like a document and shown as a proposal. The user confirms.
- Protection: long random address that can be replaced, size and hourly limits, no loading of remote images, sender shown, content is data.
- `orders.source` already knows `email`.

### Stage 4: mailbox access

**Gmail:** `gmail.readonly` and `gmail.metadata` are restricted. An app that stores or sends such data on a server needs Google's review and a security assessment, repeated every year. Google does not state the cost. There is no permission that covers only order mails.

**Microsoft:** `Mail.Read` lets an app read the whole mailbox after the user agrees. Limits and review were not researched in depth.

**What follows:** the technical rights are always wider than what we need. That is the exact fear in reviews of Route and Shop. If it is ever built: optional, separate consent, search only for known shop senders, keep only the order data and not the mail, one click to remove it.

## Shops

No German shop we looked at offers private buyers an interface for their own orders. We read no shop's developer documentation in depth. Reading shop pages with the user's password is out of the question.

### The photo of a product

The only pages of shops that the server opens. The person gives the link to one product, the server loads that page once and takes the picture the shop marks as the product's (`Product` data, otherwise the picture for shared links). The browser makes it smaller and saves it like any other photo.

- Released by the owner on 28 December 2026. Only on request, one page per click, 30 an hour per person. No search, no crawling, no price.
- We say who asks. When a shop refuses, that counts: no tricks, no other identity. The person then pastes the picture.
- The link is not stored or logged. The photo is only for its owner and is never shown to others.
- The rules for the address are in the [security model](../security/security-model.md).

## Price intelligence

Not built. What we would need to know first:

| Question | State |
|---|---|
| Which product exactly | Needs EAN or article number. Invoices often carry only a name |
| Where a price comes from | Keepa for Amazon (paid), affiliate feeds for shops. Reading shop pages is legally and technically uncertain |
| What the user gains | Rarely a refund. Mostly: return and buy again while the window is open |
| Who promises a price match | Differs by shop and changes. Must be checked one by one |

**Possible module:** `products`, `price_points` with source and time, `price_watches` that end with the return window. The app would say "14 euros cheaper at the same shop, return possible until Friday" and show the source. It would never promise a refund. Start only if interviews name it without being asked.
