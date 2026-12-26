# Opportunity analysis

Scores run from 1 (low) to 5 (high). They are our judgement after reading the sources, not measurements. "Difficulty to compete" and "Existing solutions" are good for us when low, so they are subtracted.

| # | Problem | Severity | Frequency | Frustration | Willingness to pay | Feasible now | Long-term value | Existing solutions | Difficulty to compete | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Refund does not arrive and nobody reminds you | 5 | 3 | 5 | 4 | 5 | 4 | 2 | 2 | **22** |
| 2 | Return deadline missed across several shops | 4 | 4 | 4 | 3 | 5 | 4 | 3 | 3 | **18** |
| 3 | Invoice or warranty cannot be found when something breaks | 5 | 1 | 5 | 3 | 5 | 5 | 3 | 3 | **18** |
| 4 | One purchase is spread over mailbox, shop account, carrier and bank | 3 | 5 | 3 | 2 | 3 | 5 | 2 | 4 | **15** |
| 5 | No overview of what was really spent after refunds | 3 | 4 | 3 | 3 | 4 | 4 | 4 | 4 | **13** |
| 6 | Money left on the table: product got cheaper after purchase | 3 | 3 | 3 | 3 | 1 | 4 | 3 | 5 | **9** |
| 7 | Where is my parcel | 3 | 5 | 2 | 1 | 3 | 2 | 5 | 5 | **6** |

**Decision:** 1, 2 and 3 are the core. 4 is what holds them together. 5 is included because the data is already there. 6 is prepared as a later module. 7 is included as a part of an order, never as the reason to come.

## The questions from the brief

**Why do people still search their inbox?** It is the only place that has every shop. Confirmation, dispatch note, invoice and return label arrive there without anyone doing anything. The inbox is complete but not organised. An organiser that needs typing is organised but not complete. Closing that gap is the hardest product problem here (see "Weakest point").

**Why is it hard across several retailers?** Each shop has its own account, period, return method and refund timing. No shop has a reason to show the others.

**Why are return deadlines forgotten?** The date is rarely stated as a date. The buyer has to know when the parcel came, find the period and count. The decision to return is put off, and nothing happens until it is too late.

**Why are invoices disconnected from purchases?** They come later, as a PDF in a separate email or only in the shop account, and are needed months or years later by someone who no longer remembers the shop.

**Why are refunds hard to monitor?** The money comes back to a different place than the one where the return was started, days or weeks later, often as part of a larger amount or minus a fee. No system expects it, so no system notices when it is missing.

**Why is warranty information hard to find?** Three kinds exist (statutory, manufacturer, insurance), from different parties with different lengths. **Fact:** even the basic rule differs between EU countries [L2].

**Why do trackers become useless after delivery?** Their data source is the carrier, and the carrier's job ends at the door. **Fact:** Google says so about its own product [P1].

**Why several apps for one purchase?** Shop, carrier, payment service and mailbox each own one part of the story and earn money from that part.

**What would make someone open OWNLY AI every week?** Our hypotheses, strongest first:

1. An open refund with an amount. People check on money.
2. A parcel on its way, even though others do this better.
3. A return decision with days left.
4. Spending against a budget near the end of the month.

A warranty is worth a lot and never brings anyone back weekly. This is why the overview shows only what needs attention, and says so when nothing does. A weekly visit without a reason should not be forced.

## Weakest point

Entering purchases by hand. The first version reduces it with sample data to look around, a form that needs a shop, a product and a price, and reading an uploaded invoice when AI is connected. It does not remove it. If the interviews show that people like the result but stop entering orders after two weeks, email forwarding to a personal address becomes the next thing to build, before any other feature. Reasons for forwarding instead of mailbox access: [integrations](../architecture/integrations.md).

## Signals that we are wrong

- Fewer than half of interviewees can name an open refund, missed deadline or lost invoice from the past three months.
- Test users save three orders and none in week three.
- People say their mailbox search is good enough after seeing the product.
