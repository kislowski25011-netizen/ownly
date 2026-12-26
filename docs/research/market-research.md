# Market research

Read in December 2026. Every number links to its source in [research-sources.md](research-sources.md) by the code in brackets. Four labels are used throughout the research folder:

- **Fact**: stated by the linked source. Surveys are facts about what people answered, not about what they do.
- **Estimate**: someone's projection, named.
- **Assumption**: we act on it without proof.
- **Hypothesis**: we need to test it. Each one names the test.

## Summary

1. The problem after delivery is real and measured in Germany. **Fact:** 49% of 978 online shoppers said they had kept a product they did not want because returning it was too complicated [M2].
2. Parcel tracking on its own is no longer a product. Google and Apple are building order tracking into the phone, and strong free trackers exist. **Fact:** Google states that returns and refunds are not handled by Wallet [P1].
3. The open space is the time after the parcel arrives: return deadline, refund, invoice, warranty. That is where OWNLY AI starts.
4. Small apps for return deadlines appeared in numbers during 2026 and have few or no ratings. Building one is easy. Being found and being kept is not. **This is the main business risk.**
5. Nothing here proves that people will open OWNLY AI every week or pay for it. Both need the interviews in [customer-personas.md](customer-personas.md).

## Germany

### How much people shop and return

- **Fact:** 96% of 1,120 people surveyed had shopped online in the last 12 months, 36% of the shoppers at least weekly [M1].
- **Fact:** 85% use large marketplaces, 51% have ordered from shops such as Temu or Shein [M1].
- **Estimate** (Asdecker, University of Bamberg, via ZDF): about 550 million return parcels in 2025, a record. Nearly every fourth parcel comes back in full or in part, clothing most often [M3].
- **Fact:** 94% call fast refunds and free returns important, 68% want longer return periods [M2].

### Trust and AI

- **Fact:** 62% trust retailers with their data [M1]. That is trust in shops, not in a new app that sees all shops together. **Assumption:** we start lower.
- **Fact:** 21% would let an AI handle shopping for them, 43% among 16 to 29 year olds [M1]. 37% of people use AI weekly, 68% of those under 30 [M4].
- What follows: AI helps younger people try the product. It is not the reason older shoppers come. The app has to work without it.

### Disputes

- **Fact:** consumer advice centres publish guidance on shops that refuse or delay refunds. Their advice is to keep the proof of posting and to set a 14 day deadline in writing [L3]. OWNLY AI stores the proof and prepares that message.
- **Fact:** a consumer centre reported rising complaints about ASOS returns in August 2024. It gave no numbers [L4], so we give none.

### Law that shapes the product

This is background for product decisions, not legal advice.

- **Fact:** the EU withdrawal period for most online purchases is 14 days from receiving the goods. Since 19 June 2026 traders must offer a withdrawal button online [L1].
- **Fact:** the statutory warranty for new goods is at least two years in the EU. In Germany the first 12 months favour the buyer on the question of proof. A manufacturer's guarantee is voluntary and separate [L2].
- What follows: "return window", "statutory warranty" and "manufacturer's guarantee" are three different things in the app.

### Retailer differences

**Fact:** periods differ widely. An editorial overview lists 14 days at Douglas, dm, Rossmann and Thalia, 30 at H&M, Zalando and About You, 90 at toom, 365 at IKEA [M5]. It is one editorial source and shops change their terms, so the app shows these periods as estimates until someone checks each shop's own page.

### Payment and carriers

PayPal, invoice and Klarna are common in Germany. We have not collected market shares and quote none. Carriers that matter first: DHL, Hermes, DPD, GLS, UPS, FedEx, Amazon. All are selectable. Only DHL has a tracking interface we could prepare (see [the integration notes](../architecture/integrations.md)).

## Europe

| Topic | What differs | What OWNLY AI does today |
|---|---|---|
| Return right | 14 day withdrawal across the EU [L1]. Not in Switzerland, where a shop's own terms decide | The 14 day estimate applies only to EU and EEA countries. Everywhere else, also in Switzerland and the UK, the date is unknown until entered |
| Statutory warranty | At least two years. Three in Spain, Portugal and Sweden [L2] | Dates are suggested and can be changed |
| Currencies | EUR, CHF, GBP, PLN, SEK, DKK, NOK, CZK and more | Stored per order, never added together |
| Languages | One language per country at least | English interface now. German comes first, see [ROADMAP](../../ROADMAP.md) |
| Dates and numbers | 1.299,95 against 1,299.95 | Shown and read in the user's format |
| Data protection | GDPR in the EU and EEA, UK GDPR, Swiss FADP | See [the data protection notes](../security/data-protection.md) |

**Assumption:** the EEA countries Norway, Iceland and Liechtenstein apply the same 14 days to ordinary goods. The UK has its own law, which we have not checked, so the app does not guess there.

## International

- **Fact:** Google Wallet order tracking started in the United States only [P1]. The United States is where the platforms are strongest, so it is the worst place to start.
- **Fact:** the most used independent trackers work worldwide and are free or cost a few dollars a year [C2, C3].
- Outside the EU there is no general right to return an online purchase that we can rely on. The app then says it does not know instead of guessing.
- US credit card benefits (extended warranty, purchase protection) come up often in US apps. We have not researched them.
- Consumer law, tax and language work per country is large. **Recommendation:** no country outside the EU before Germany shows that people stay.

## Where the need is strongest first

**Hypothesis:** people in Germany aged about 20 to 40 who order clothing and shoes at several shops and send part of it back. They have the highest number of open deadlines and open refunds at once.

- For: return rates are highest in clothing [M3], and this group uses AI and social media most [M4].
- Against: Zalando, H&M and similar apps already show their own returns well. OWNLY AI only helps people who use several shops.
- **Test:** ten interviews in this group and ten with people who buy electronics. Compare how many can name an open refund or a missed deadline from the last three months.

## Paying for it

**Fact:** Finanzguru shows that German consumers pay for a tool that organises money (in-app purchases from 0.99 to 35.99 euros) [C9]. Parcel asks for a few dollars a year [C3]. New US return apps ask up to 49.99 dollars a year and have no ratings yet [C11, C12].

**Assumption:** a price would sit nearer 20 to 30 euros a year than 60. There is no evidence from our own users, and no payment is built. The prices in the project context file remain hypotheses.

## What we could not find out

- How often people miss a return deadline or lose a refund, and how much money that is.
- How long users keep a purchase organiser installed.
- Market shares of return and warranty apps in Germany.
- Whether statutory warranty claims fail because of missing invoices. Often said, no source read.
