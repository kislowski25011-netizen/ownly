# Data protection notes

**This is technical preparation, not legal advice, and no statement that OWNLY AI meets the GDPR.** The points marked "lawyer" need a qualified review before real people use the product.

## What is processed

| Data | Why | Suggested legal basis (lawyer) | Kept |
|---|---|---|---|
| Email, password hash | Account | Contract, Art. 6(1)(b) | Until the account is deleted |
| First name, country, currency, time zone | Correct rules, dates and amounts | Contract | same |
| Orders, prices, parcels, returns, refunds, warranties, notes | The product itself | Contract | same, or until the entry is deleted |
| Messages to shops: kind, address, time, whether sent. Not the text | Showing what was sent, no double messages | Contract | same, or until the order is deleted |
| Facts from forwarded order emails: shop, sender, order number, day, amounts, products, tracking number, and an attached invoice or credit note as PDF. Not the subject, text or other attachments | Proposing orders | Contract | Until accepted or removed. **A period for forgotten ones should be set** |
| Personal address for order emails, time of the last email | Receiving them | Contract | Until replaced, switched off or the account is deleted |
| Uploaded documents. Can contain address, customer number, payment details | Keeping invoices | Contract | same |
| Questions and answers | Conversation history | Contract, and consent for the AI part | Until the conversation or the account is deleted |
| Question, records or file sent to Anthropic | Free answers, reading documents | Consent, Art. 6(1)(a) | Up to 30 days at the provider with the default model |
| Kind and time of deletions | Tracing problems | Legitimate interest | Until the account is deleted. **A shorter period should be set** |
| Counters for limits | Protection against abuse | Legitimate interest | One day, removed with the next use |
| Kind of error, page, position in the code | Finding mistakes | Legitimate interest. No person in it | 90 days after the last time |
| Waiting list address | One message at the start | Consent | **No deletion date yet** |
| Session cookies | Staying logged in | Necessary, § 25(2) TDDDG (lawyer) | 90 days after the last visit, or until logging out |
| Unfinished order form, on the device only | Not losing what was typed | Necessary for the form, § 25(2) TDDDG (lawyer) | Seven days, or until logging out |

**Sensitive data:** purchases can point to health, religion or sexuality (Art. 9). The app does not ask for it, does not sort by it and says so on the privacy page. Whether storing what a user types needs explicit consent is a question for a lawyer.

**Children:** no minimum age is asked. Consent for online services needs an age of 16 in Germany (Art. 8). Decide with a lawyer.

## Collecting little, in practice

- No access to a mailbox. Only mails that the person passes on arrive, they are read in memory and not saved.
- No bank account, no location, no address field, no phone number, no contacts.
- The first name is optional.
- PDF invoices and pasted text are read on the device. The text goes nowhere.
- The AI does not get name, email address or account id.
- No tracking and no third-party scripts, fonts or images. The privacy page has no hidden exceptions.
- Usage counters hold numbers, no content.

## Rights

| Right | How | State |
|---|---|---|
| Information and copy | Settings, "Download my data": one archive with all records and files | Built |
| Correction | Everything can be edited | Built |
| Deletion | Settings, "Delete account": rows, files and login | Built and tested |
| Withdraw consent | Switch for AI in Settings | Built |
| Objection, complaint | Contact address | **Missing: needs the operator's details** |

Backups at Supabase keep deleted data until they expire (seven days on Pro when read).

## Companies involved

| Company | For | Place | Needed |
|---|---|---|---|
| Supabase | Database, login, files | Choose Frankfurt. US company | Processing agreement, transfer check |
| Shops, when a person gives the link to a product or accepts a mail that names pictures of the products | One request for that page or picture, to load the photo. The shop sees our server's address, a typed link is not stored, one from a mail only until the photo is there | Depends on the shop | Named in the draft of the privacy notice |
| Hosting (Vercel suggested) | Running the app | `fra1`. US company | same |
| Anthropic | AI, optional | United States | same, and the consent text |
| DHL | Live status, optional | Germany | Check the roles. The tracking number is sent |
| Service that receives order emails (CloudMailin planned) | Passing on forwarded mails. It sees the whole mail | Not set up. Ask for the region | Processing agreement, and the answer whether texts are kept |
| Mail sender | Confirmation, reminders. A reminder contains product name, shop and date. A message to a shop contains name, email address, order number, products and dates | Not chosen | Prefer the EU |

**Transfers to the United States** (lawyer): check for each company whether it is certified under the EU-US Data Privacy Framework, or whether standard contractual clauses are needed. We have not checked this.

## Consent for AI

Off at the start. Switched on in Settings next to a text that names the receiver, the content and the place. The time is stored. Without consent the server never builds a request, it is not only hidden in the interface.

## Open before launch

- [ ] Operator's details. The pages for them exist (`/impressum`, `/kontakt`) and name what is missing (§ 5 DDG) (lawyer)
- [ ] Complete privacy notice with legal bases, periods, recipients, authority (lawyer)
- [ ] Terms of use (lawyer)
- [ ] Processing agreements signed and filed
- [ ] Record of processing activities (Art. 30)
- [ ] Decide whether an impact assessment is needed (Art. 35), because purchase histories say a lot about people (lawyer)
- [ ] Confirmation mail for the waiting list, with a way to leave
- [ ] Fixed periods for the audit log, inactive accounts and the waiting list
- [ ] Wording about return and warranty rights (lawyer)
- [ ] EU AI Act: check the duty to say that people talk to an AI. The page says it already (lawyer)
