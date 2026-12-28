# Decisions

Newest questions can reopen any of these. "Sure" says how much we know. All made on 26 and 27 December 2026.

| Nr | Decision | Instead of | Because | Sure | Look again when |
|---|---|---|---|---|---|
| 1 | Start with the time **after** delivery | Tracking first | Google and Apple take over tracking and leave out returns and refunds | High | Google or Apple add returns in Europe |
| 2 | No mailbox access, not needed for anything | Import from Gmail | Restricted rights, yearly assessment, most common fear in reviews | High | Forwarding is not enough |
| 3 | Germany first, English texts at the start | Both languages at once | One set of texts while the product still changes. Dates, money and rules are German from the start | High | Done on 27 December: 32 |
| 4 | Next.js and Supabase | Separate backend, Firebase | One project, access rules in the database | High | Work in the background grows |
| 5 | The database decides about access. Everything a person does runs with their own rights | Checks in the code | One forgotten check must not show another person's purchases | High | One exception since 27 December: 25 |
| 6 | Return date is calculated, with its reason | Stored | A corrected rule is right everywhere | High | Reminders for very many people |
| 7 | An unknown rule stays unknown | 14 days everywhere | A wrong date costs money and trust | High | |
| 8 | 14 days are assumed only in the EU and EEA | Also UK and Switzerland | Not checked there | Medium | Someone checks them |
| 9 | Amounts in whole cents, currencies never added | Conversion | No reliable rate for the day of each purchase | High | People with several currencies ask |
| 10 | Refunds lower the month of the purchase | The month of the payment | The question is "what did this month's shopping cost" | Medium | Testers are confused |
| 11 | A budget has free dates, the shortest matching one counts | Months plus built-in occasions | Fits holidays, Ramadan, school or anything else without assuming a religion | High | |
| 12 | Assistant works without AI | Only with a key | Useful from the first day, nothing leaves the server | High | |
| 13 | AI off until allowed, reads only | On at the start | Purchases are private. A wrong action costs money | High | |
| 14 | Anthropic Messages API with own loop | Hosted agent, framework | Short loop, tools with the user's rights, conversations in our database | High | Tasks become long |
| 15 | Opus 5.6 as the standard model | A cheaper one | Quality first until it is measured. It means 30 days of storage at the provider | Low | First 50 real questions |
| 16 | Observations inside Overview, no page | "Insights" page from the brief | Read once, then forgotten | Medium | People look for them |
| 17 | No price or plan on the landing page | Prices from the context file | They are not tested and no model is approved | High | The owner decides |
| 18 | Ink and green, one typeface, the lifeline | Three other directions | See the design system | Medium | First tests |
| 19 | CSS and React's own `<ViewTransition>` for motion | Motion, GSAP | Stable since React 19.3 and part of Next.js. Lets the line travel from a list to its order without a library. [One comparison](https://blog.logrocket.com/react-viewtransition-vs-motion-comparing-animation-approaches/) measured 39 kB less script than Motion | High | Dragging |
| 20 | Radix with own look | shadcn/ui | The look would have been replaced anyway | High | |
| 21 | No analytics and no error service yet | Adding them now | Only the owner uses the app. Each one processes data | High | Before the closed test |
| 22 | Shops without a confirmed period show none | Copying lists from the web | Amazon and others differ by product | High | Decided for 29 shops, see [the list](docs/research/return-periods.md) |
| 23 | Households later | Now | Changes every access rule | Medium | Interviews with families |
| 24 | Manual shipping status is marked "entered by you" | Invented steps | No simulated tracking | High | |
| 25 | The reminder job has a server key that skips the access rules, limited in the database to reading what a reminder needs | A second set of rules in SQL | Nobody is signed in when it runs, and the same function as in the app decides what is due. In the tables the key cannot read chats, budgets or logs and cannot change purchases, which a test checks. For accounts and files Supabase allows no such limit, so the key must be guarded | High | More jobs need it |
| 26 | Email reminders are off until chosen, at most one a day, each subject once | On for everyone, weekly repeats | An inbox is not a dashboard | High | Testers miss deadlines |
| 27 | Mail over SMTP with `nodemailer` | The library of one provider | Every provider offers SMTP, and tests use the local mailbox | High | Delivery reports are needed |
| 28 | A month budget is a normal period that covers one month | A second table | One rule decides which budget counts | High | |
| 29 | A changed shop becomes the person's own copy | Editing the shared entry | One person must not change deadlines for others | High | |
| 30 | Categories are suggested from words in the product name | Asking AI for every order | Instant, free, nothing leaves the server. AI adds its own when it reads an invoice. The person sees and can change both | Medium | Many are corrected |
| 31 | Search as a dialog with Ctrl or Cmd and K | A search page | Reachable everywhere, works with the keyboard alone | High | |
| 32 | Own small translation layer (`src/i18n`), the English text is the key | `next-intl` | `next-intl` 4.17 can use the text as the key only in an experimental mode. Ours is about 70 lines, and a missing German text or gap is a type error | High | A third language, or translators who need files |
| 33 | German at `/`, English at `/en`. Inside the app a cookie and the profile decide | `/de/...` in front of every address | Search engines need both public pages, people do not need two addresses for their orders | High | |
| 34 | People are addressed with "du", messages to shops use "Sie" | "Sie" everywhere | The first group is 20 to 40 and orders fashion. A letter to a shop stays polite | Medium | Interviews |
| 35 | Language and country are separate (`en-DE`) | One choice for both | An English speaker in Germany still reads 1.299,00 € | High | |
| 36 | Longer periods are dated rows per shop, the latest applicable date wins | A Christmas rule in the code | No holiday is hardcoded, and an announcement never shortens the normal period | High | Shops with rules per product group |
| 37 | Where a shop counts from the order, the 14-day withdrawal period is the minimum. A person's own rule is never changed | Showing the shop's date only | After a late delivery the app would say "over" too early | Medium | Legal review |
| 38 | Error reports in our own table, without the message | Sentry or another service | A message can contain what someone typed. No further company gets data. Grouped and limited, so nobody can fill it | Medium | More errors than one person can read |
| 39 | Offline there is one page, no purchases are stored on the device | Full offline mode | Shared phones, and logging out has to leave nothing behind | High | Interviews show people need it in the shop |
| 40 | The export is a zip written while it downloads, with `fflate` | Building it completely first, or our own zip code | Only one file in memory at a time. Small, no further dependencies, MIT licence | High | Exports above 4 GB |
| 41 | New tables and functions are closed until a migration opens them | Supabase's open default | A forgotten line must not show data | High | |
| 42 | German texts are split by area, each text in exactly one file | One large file | Several people can work at once, a test finds doubles | High | A third language |
| 43 | A price that nobody gave is saved as unknown (`price_known`), and an unknown order date as well (`ordered_on_known`) | 0,00 and today | People know the total, not each price. A wrong number would spread into refunds and spending | High | |
| 44 | PDF invoices are read on the device with `pdfjs-dist` (Apache-2.0, Mozilla). About 156 kB plus a 396 kB worker, compressed, loaded only when a PDF is chosen | Sending every invoice to an AI | Free, instant, nothing leaves the device. Products are only filled in when they explain the total to the cent | High | Photos turn out to be most of what people have |
| 45 | An unfinished order stays on the device for seven days, per account, and goes with logging out | Nothing on the device (39) | Losing a typed order is worse. Only the form, no saved purchases | Medium | Shared phones cause trouble |
| 46 | Files go from the browser straight to storage with a signed address. The server checks the first bytes afterwards | Through our server | Hosts limit the size of a request to a few megabytes | High | |
| 47 | Every form carries a number of its own (`request_id`) | Blocking the button only | A lost answer on a train must not create a second order or credit | High | |
| 48 | The 14-day minimum also applies to a person's own shop rule. Changes 37 | Leaving their rule untouched | People enter the shop's days, not the law's | Medium | Legal review |
| 49 | A last day on a weekend or a holiday moves to the next working day only in Germany and only for holidays of the whole country | Everywhere, or nowhere | § 193 BGB. Holidays of single states would need the address | Medium | Austria |
| 50 | With private sellers there is no return period until the person says it was a business | 14 days for all | There is no right of withdrawal between private people | High | |
| 51 | Rights when something breaks are worked out when shown, never stored | A saved warranty for each order | A corrected rule is right everywhere, same as 6 | Medium | Legal review |
| 52 | A message quotes the law only in the second reminder | Always | The first message should be friendly. Most shops pay then | Medium | Interviews |
| 53 | After writing to the shop, the overview stays quiet for 14 days | Reminding every day | The next step is the shop's | Medium | |
| 54 | A reminder is claimed, sent, then confirmed | Marked as sent first | If the job breaks off, the next one sends it | High | |
| 55 | An ended session opens the login on top of the page. If someone else logs in there, the page is loaded anew | Sending to the login page | Typed text stays. The second person must not see the first one's page | High | |
| 56 | Session cookies are closed to scripts and last 90 days | Supabase's standard, readable by scripts | No script needs them | High | |
| 57 | AI calls are counted before the call, per person and for everybody | After it | Costs have a ceiling even when many calls run at once | High | Many real users |
| 58 | No login limit of our own per address | Locking an account after wrong passwords | Anyone could lock others out. Supabase limits by sender | Medium | |
| 59 | One rule for lines: dark is past, colour is what is left, a ring is estimated, a filled dot is certain | Different bars per page | Learned once, read everywhere | High | First tests |
| 60 | Headline "Dein Paket ist da. Den Rest merken wir uns." | "Everything you buy. Finally organized." | Says when the product helps | Medium | Five people read it |
| 61 | A public page only for shops whose period we read on their own site | All shops people search for | A guess on a public page costs trust | High | |
| 62 | A defect leads to a repair, not into a return | One path for both | Different rights and different money | High | Repairs are tracked |
| 63 | One service worker for both languages | One per language | Two could reload each other without end | High | |
| 64 | Work goes in stages, each released by the owner. Findings of other stages are only written down | Working through all phases at once | The owner wants to see each area finished before the next | High | The owner says so |
| 65 | White is the standard on every device | Following the device | The owner asked for it. "System" can still be chosen | High | |
| 66 | Instrument Sans instead of Schibsted Grotesk | Eight other families | Equal figures without widened commas, narrower for German | High | |
| 67 | The parcel is CSS 3D, the scroll story is CSS alone | three.js, an animation library | No new dependency, readable without scripts, the text in it stays text | High | A browser breaks it |
| 68 | 3D only on the website and the login, not in the app | Also in the app | People open the app for an answer, not for a picture | High | |
| 69 | The film on the landing page is a row of own renderings on a canvas | A 3D scene in the browser, a video, stock photos, an image model | Looks like a photo, no new dependency, follows the scroll position in both directions, costs nothing, no rights of others | High | It loads too slowly on real phones |
| 70 | Lenis lets the wheel glide on the landing page only | Native scrolling everywhere | Chosen by the owner. The film follows an even movement instead of the steps of a mouse wheel. Touch, keyboard and reduced motion keep the native way, the app is not touched | High | People find it slow |
| 71 | GSAP moves the landing page, also where CSS could follow the scroll position | CSS view timelines | Chosen by the owner. The same in all browsers, one time line for the whole film. Free also for commercial use under its [standard licence](https://gsap.com/standard-license), as long as we build no visual animation editor. Replaces 67 for the landing page, 19 stays for the app | High | The licence changes |
| 72 | Three components of React Bits as shortened copies: ScrollReveal, ScrollFloat, Magnet | Its installer, the whole library | Chosen by the owner. About 60 lines each instead of 300, readable without scripts, still with reduced motion | High | |
| 73 | The graphics card calculates the places between two pictures of the film (own WebGL, about 350 lines) | More pictures, a video, a 3D scene in the browser | The film jerked on the owner's screen, because pictures alone jump. The 3D scene says exactly how everything moves, so every pixel of scrolling moves the camera and edges stay sharp. About 0.7 MB more on wide windows, 0.3 MB on phones, no new dependency | Medium | It jerks on real phones |
| 74 | Headphones are the example purchase on the landing page | A rain jacket on white paper | The owner wanted something real in the parcel. Headphones can be recognised at once from above, and all four cards fit them. Own model, no brand | High | |
| 75 | The headphones further down are a real model, drawn by about 250 lines of our own WebGL | three.js, a row of pictures, a video made by an AI service | They must follow the hand, a video cannot. No new dependency. 380 KB, loaded one screen before they are needed | Medium | More models are needed, then three.js |
| 76 | That section holds the page for almost four screens | A list of four rows | The owner found the lower part boring. Each word gets one clear movement: folded for the way back, worn while waiting, in parts when broken | Medium | People skip it |
| 77 | White paper in the parcel and a backpack as the example purchase. Replaces 74 | Another product in the parcel | The owner rejected the headphones and asked for the paper again. No product is shown, so none can look wrong | High | |
| 78 | A book tells what one buys along, drawn by about 600 lines of our own WebGL. Replaces 75 | three.js, a rendered row of pictures | The owner suggested a book. Turning pages fit four facts one after the other, and the pages can carry real text. No model file to load and no new dependency | High | People skip it |
| 79 | The film has fewer pictures with 2.25 times the pixels, and shows one at a time except for a short change-over | The earlier 51 pictures at 1440 x 810, always two of them mixed | The owner saw that door, wall and plant had become softer. Mixing two pictures was the cause. The film weighs more than before | Medium | It loads too slowly on phones |
| 80 | *Withdrawn by 83.* The overview shows purchases as 3D parcels, drawn by our own WebGL. Replaces 68 for the overview only | A flat time line as before, three.js, a rendered video | The owner wants the overview as strong as the landing page and not as a page to scroll. A parcel has a purpose here: its place is its day or its state, its height its price. No new dependency. The list beside it says the same, so nothing depends on the picture | Medium | It is slow on real phones, or people read the list only |
| 81 | *Withdrawn by 83.* GSAP also moves the overview. Widens 71 | CSS, React's own transitions | Parcels, camera and time have to move together and be interruptible at any moment. It is loaded after the page can be used | High | |
| 82 | *Withdrawn by 83.* Time can be pulled ahead, but only shows what follows from saved dates | A forecast | "If you change nothing" needs no guess: a window is over, a parcel or money should have come. New purchases are never predicted | High | |
| 83 | The overview is one calm screen with a picture of the front door and only facts. Replaces 80, 81 and 82 | The 3D parcels, a plain white page | The owner tried the parcels and found them too interactive: no boxes to press, only information, but beautiful to look at. The picture is our own rendering of the door of the landing page, so nothing new is loaded but two pictures | High | The picture tires people who open the page every day |
| 84 | OWNLY AI sends messages to shops itself, over our own mail provider. The person is the sender by name, gets a copy and all answers | Only opening the person's mail program, access to the person's mailbox | The owner asked for one button. No mailbox rights are needed. The server writes the letter again from saved records, so little can be misused: only the name, the address and the description of a defect are typed. Ten a day per person, 200 for everybody, five minutes between equal messages. No text is stored. Without a mail provider the button opens the finished message with the address filled in | High | Shops do not accept messages from a sender that is not the customer's own address |
| 85 | Shop addresses come from the shops' own pages, with source and day. Where a shop only has a form, the person types the address | Guessing, lists of others | A withdrawal to a wrong address can cost the right to it | High | |
| 86 | The light on the overview changes every time the page opens | Once per visit | The owner missed it after coming back from another page | High | It tires people |
| 87 | The orders are a light collection: every purchase stands on its own stage, the order page has a printed receipt. A second view is a plain table | The calm picture of the overview again, rows of text, cards with shadows | The owner wanted the page as strong as the others but in a style of its own. What was bought is recognised by its shape before anything is read, and the table serves people who look something up | High | People use only the table |
| 88 | Without a photo a white model of the kind of product stands there: thirteen own models, one dark part each | Photos from shops or picture libraries, coloured icons, an empty frame | A strange photo would claim something about the purchase. A white model is plainly no photo, and the page says so. Own work, no licence, no brand | High | |
| 89 | People add their own photos. The browser makes them smaller and leaves out the place, the file lies in the private bucket of the documents | A public bucket, an image service, fetching pictures from shops | The rules, the limit and the removal with the account already hold for that bucket. Shops' pictures belong to the shops | High | |
| 90 | On a phone the order form keeps one bar at the bottom, its own | Both bars above each other | Together they hid the field that was being filled in. "Cancel" leads back | High | |
| 91 | Replaces 88. Real photos only, no models. Sample orders show licensed catalogue photos, real orders the picture the person pastes or uploads; without one the frame says "No photo yet" | Keeping the models; searching a photo by product name | The owner rejected the models. A search by name often finds another product, which would show a guess as a fact | High | |
| 92 | Orders are grouped by what is left to do | Months; one grid without headings | What still has a deadline or open money must not hide between finished orders | High | |

## Open

- Vercel or another host. Vercel is prepared for the closed test. Its free plan is not for commercial use, so a public start needs Pro or another host in Frankfurt.
- Stripe or a seller of record, if there is ever a plan. Leaning to a seller of record.
- Mail provider. Any with SMTP works, preferably in the EU.
- Whether OWNLY AI stays the name, after the trademark check.
