# Acceptance criteria

"Test" names the file that proves it: `unit/…`, `integration/…` or `e2e/…` under `tests/`.

## Orders
| Given | When | Then | Test |
|---|---|---|---|
| An empty form | it is submitted | nothing is saved, the first wrong field has the focus | e2e/journeys |
| Two products at 49,95 and 30 | the prices are entered | "You paid" shows 79,95 and can be changed | e2e/journeys |
| One of two products is invalid | the order is saved | neither order nor products exist afterwards | integration/workflows |
| A shop typed as " zalando " | the order is saved | the known shop Zalando is used | integration/workflows |
| The search text "%%%" | a search runs | the characters are taken literally | integration/workflows |

## Return date
| Given | When | Then | Test |
|---|---|---|---|
| A date the user entered | the order is shown | that date, not marked as estimated | unit/returns |
| A shop with 30 days from delivery | delivered on 5 June | 5 July, marked as estimated | unit/returns |
| A shop that takes orders from certain days back for longer | the order lies inside or outside those days | the longer date, or the normal one | unit/returns, e2e/planning |
| A shop with 30 days from the order, delivered after 27 days | the order is shown | 14 days from delivery, with the reason | unit/returns |
| A shop without a known period, in the EU | delivered | 14 days, with the reason | unit/returns |
| The same in the US or Switzerland | delivered | unknown, no invented date | unit/returns |
| Not delivered yet | shown | the clock has not started | unit/returns |

## Returns and refunds
| Given | When | Then | Test |
|---|---|---|---|
| Two bought, one going back | two more are returned | refused | integration/workflows |
| A return not sent yet | it is set to refunded, even past the interface | refused | integration/workflows |
| Two pieces going back | the order is edited to one piece | refused with a reason | integration/workflows |
| 49,95 expected, 44,95 received | it is saved | spending goes down by 44,95 | e2e/journeys |
| Sent 14 days ago | the overview opens | no notice. From day 15: a notice with the amount | unit/spending-insights |

## Money and budget
| Given | When | Then | Test |
|---|---|---|---|
| "1.299,95", "1,299.95" or "1299.95" | typed | the same amount | unit/dates-money |
| Orders in EUR and CHF | spending is shown | two separate totals | unit/spending-insights |
| Shared shipping cost over three categories | split | the parts add up to the cent | unit/spending-insights |
| A period from 8 February to 9 March | 5 March | that period counts, from 10 March the month again | unit/spending-insights |

## Documents
| Given | When | Then | Test |
|---|---|---|---|
| A web page renamed to invoice.png | uploaded | refused by its content | e2e/journeys, unit/documents-tracking |
| An invoice whose prices do not add up | it is read | nothing is corrected silently, the difference is named | unit/documents-tracking |
| Another account has the address of the file | it is opened | no access, also with a direct link to storage | integration/access |

## Assistant
| Given | When | Then | Test |
|---|---|---|---|
| A question in German or English | asked without a model | the right records with links | unit/assistant, e2e/journeys |
| The model calls an unknown tool or sends wrong input | in an answer | nothing runs | unit/assistant |
| The model names a record it did not look up | in an answer | no link appears | unit/assistant |
| Another website sends the request | with the user's cookie | refused | e2e/journeys |

## Access and account
| Given | When | Then | Test |
|---|---|---|---|
| Two accounts | one tries to read, change or delete rows of the other | nothing, in all 17 personal tables | integration/access |
| A new table without a test | the tests run | they fail | integration/access |
| An account with data | it is deleted | no row is left, the login fails | integration/workflows, e2e/journeys |

## Every page
Accessible in light and dark (axe, WCAG 2.2 AA), no console errors, no sideways scrolling at 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px. Test: e2e/pages.
