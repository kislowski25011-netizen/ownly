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

**What real tracking needs.** Nothing here is connected, and the deliveries page never claims to be live.

1. A key for each carrier or one for an aggregator, kept on the server only. For DHL it is `DHL_API_KEY`, the rest of the code is there.
2. The owner's yes to what is sent out: the tracking number, nothing else. Some carriers also ask for the postcode of the recipient. That would be personal data and needs its own consent.
3. A contract about data processing with an aggregator, because it sees which parcels belong together.
4. A schedule that asks only for open parcels and respects the limit of the key, or a webhook with a checked signature.
5. A table that turns the carrier's codes into our six words. A code that is not in it is shown as it is.
6. The time of the last answer next to every status. After three days without news the page says that it may be out of date.

Aggregators compared: AfterShip from $35 a month, TrackingMore from $9, Ship24 with ten parcels free. **Decision:** none before there is income. The link to the carrier is free and always right.

## Messages to shops

One button sends the letter over the same mail provider as the reminders. `start_shop_message` notes it and checks owner and limits, then the mail leaves, then `finish_shop_message` notes the result. If it stays unclear whether the mail arrived, the note stays at "sending" and the person is told to look for the copy. Addresses are columns of `retailers` with source and day.

## Import from email, in five stages

| Stage | What | State |
|---|---|---|
| 1 | Type it in | Built |
| 2 | Upload an invoice and let it be read | Built, needs a key |
| 3 | Forward a confirmation to a personal address | Built, waits for a receiving service |
| 4 | Connect a mailbox, only with narrow permission | Not before stage 3 has shown demand |
| 5 | Automatic updates | Follows from 4 |

### Stage 3: forwarding

A person creates an address of their own in Settings. A rule in their mailbox passes on mails whose subject has words such as "Bestellung" or "versandt". We receive only what they send, and never have access to the mailbox.

1. The receiving service turns the mail into JSON and posts it to `/api/mail/incoming`. The format is that of [CloudMailin](https://www.cloudmailin.com). The route wants the password in `MAIL_IN_SECRET`.
2. `src/features/mail` reads the mail in memory with fixed rules, without AI. It opens no link and loads no picture. The addresses of pictures that carry the name of a product in the mail are kept as facts and loaded only after the person has accepted the mail, see below.
3. `receive_mail` finds the person by the 24 characters in the address and saves the facts only: shop, sender, order number, day, amounts, products, carrier, tracking number, and the link and code when Gmail asks for confirmation. Subject and text are never saved. A PDF with an invoice or credit note is read on the server (`pdf.ts`) and waits with the entry, other attachments are dropped. Anything that is not about an order is dropped, only the time of the last mail stays.
4. The facts wait on the Orders page, all mails of one order as one entry (`bundle.ts`). One press accepts the order with parcel, delivery, return and refund, or all complete entries at once. Anything incomplete opens the filled-in form. On accepting, the PDFs move to the private documents of the person. The rows are deleted when the entry is accepted or removed.

Limits: 60 mails an hour and 100 waiting for each person. The address can be replaced or switched off at any time. A PDF may have 400 KB, waiting ones 5 MB together. The route takes 2 MB for each mail, the free plan of CloudMailin 512 KB. A confirmation with long terms attached can be larger and then does not arrive, the shipping and invoice mails of the same order still do.

CloudMailin was chosen because its free plan has 10,000 mails a month and works without a domain of our own ([plans](https://www.cloudmailin.com/plans), read on 28 December 2026). It keeps details about each mail for 60 days. Whether it keeps the text is not stated, so ask before real users come. Its addresses accept a `+` part: the first real mail arrived that way on 28 December 2026.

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
- A link the person types is not stored. The address of a picture from an accepted mail is kept with the product until the photo is saved or the shop refuses, then it is removed (`src/app/api/photos/[id]/shop`). Neither is logged. Such an address can carry a mark of the shop for that mail. The photo is only for its owner and is never shown to others.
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
