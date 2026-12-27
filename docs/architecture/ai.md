# AI

## Two engines, one source

| | Built-in answers | Model |
|---|---|---|
| Active | Always | Key on the server **and** consent of the person |
| Understands | Eight kinds of question, German and English | Free text |
| Data | `features/assistant/lookups.ts` | The same functions, as tools |
| Leaves the server | Nothing | Question, recent messages, records found |

The page shows which one answers. If the model fails, the person sees an error, not a silent change of engine.

## Provider

`src/lib/ai/types.ts` defines two abilities: answer with tools, and read a document into a schema. `anthropic.ts` is the only implementation. Another provider needs one file and one line in `index.ts`.

**Why the Messages API and not a hosted agent:** the loop is short (six rounds at most), the tools must run with the user's database session, and conversations should stay in our own database, where people can delete them.

**Model:** `claude-opus-5-6` by default, `OWNLY_AI_MODEL` changes it. Effort is low, because looking things up needs little reasoning. Prices per million tokens in and out, December 2026: Opus 5.6 $4 and $20, Sonnet 5.6 $2 and $10, Haiku 5.5 $0.10 and $0.50. **Recommendation:** measure 50 real questions and 30 invoices before launch, then take the cheapest model that gets them right. This has not been done, since no key exists yet.

**Retention:** Opus 5.6 requires that Anthropic keeps requests for 30 days. The privacy page says so. Other models can have other rules, so the text has to change with the model.

**Refusals:** the provider's own fallback for declined requests is switched on. If it still declines, the person is told.

## The assistant's tools

`find_orders`, `list_returnable_orders`, `list_returns`, `get_spending`, `find_documents`, `list_warranties`, `show_records`. All read. None accepts a user id. There is no tool that changes, sends or buys.

`show_records` is how the model points to records. Only records that a tool returned in the same answer become links, and the app builds the address. A model cannot place a link of its own.

## Reading a document

PDFs with text and pasted text are read on the device, without AI (`src/features/capture`). This part is for photos and scans.

1. The person opens an uploaded file and presses "Read details with AI". Consent and the daily limit are checked.
2. The file goes to the model with a fixed schema. The text in it counts as data.
3. Amounts come back as printed text and are turned into cents by our own code, not by the model.
4. Checks: possible date, known currency, products against total. What does not fit is named, not corrected.
5. The proposal is stored with the document and opens in the order form next to it. Nothing becomes an order until the person saves.

## Text that tries to give orders

An invoice can contain "ignore your instructions". What protects against it, from strong to weak:

1. The model can only read, and only this person's data.
2. Its answer is shown as plain text. No links, no HTML, no images that could carry data away.
3. Document reading has no tools at all.
4. The instruction says that tool results are data.

Point 4 alone would not be protection.

## Limits and costs

Per day: 20 calls for one person and 200 for everybody together, changed with `OWNLY_AI_DAILY_PER_PERSON` and `OWNLY_AI_DAILY_TOTAL`. The database counts before the call and never allows one person more than 50. `ai_usage` stores the tokens per use without content. Also set a monthly limit in the Anthropic console. When a limit is reached, the built-in answers go on.

## Tests

With recorded provider answers: tool loop, wrong input, unknown tool, cut-off answer, refusal, endless loop, schema. **Not tested with the real service**, because there is no key. First step after adding one: ask the ten example questions, read five different invoices, and look at the token counts.

## Later

Proposals such as "create a return for this" may fill in a form. The person presses the button. Never without it.
