# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com).

## Unreleased

### 31 December 2026

**Fixed**
- On a phone the stations of a delivery ran into each other when its date was long, for example in the next year

### Stage 5, returns and refunds, 28 December 2026

**Added**
- The returns page opens with one sentence about what is most urgent, in front of a photo of an hourglass that fills the window. The sand runs to the share of days that is left, by itself, and can be stopped
- For each return: where its date comes from and which of four kinds it is, whether the shop's terms were checked recently, product, shop, order, day of purchase, status, sending, amount, state of the refund, last change and the next step
- Each order that can still go back has its own address (`/returns?order=…`)

**Changed**
- The page of a single return has the same opening. The message to the shop opens below it
- Lists show product photos and sums. A return request and a received refund have separate words

**Removed**
- The weeks chart and the row of steps on the returns pages

### Stage 4, the deliveries, second version, 28 December 2026

**Changed**
- The deliveries page opens with one real photo that fills the window: a lorry, a van, lockers or the parcel at the door, depending on the saved status. The big sentence says when the parcel comes or came. The picture moves by itself, there is nothing to drag
- Other parcels are clean lists with product photos. Each has its own address (`/tracking?parcel=…`)
- The landing page shows one purchase in four photos that fill the window

**Removed**
- The toy street with the van that could be pulled, on both pages, with its pictures and scripts

### Stage 4, the deliveries, 28 December 2026

**Added**
- A small street, built and rendered by us, from the warehouse to the front door. A van drives to the place of the saved status, its side door opens and the parcel lands on the step. It can be pulled back and let go, a tap makes it hop, the street can be dragged. Evening pictures for the dark theme
- For each delivery: whether the day is confirmed, estimated or not available, what the status means, delays, an old status marked as such, shop, carrier, number, last status, days from order to door
- The history from the first day to the last with the source of each entry
- On the landing page the same street with six stations instead of the book

**Changed**
- A status of a carrier we do not know keeps its own code instead of becoming "on the way"
- Finished deliveries stay on the page, the latest twelve
- The privacy section of the landing page answers four questions instead of listing check marks

**Removed**
- The book and its drawing code

### Orders from emails, 28 December 2026

**Added**
- A personal address in Settings. A rule in Gmail, Outlook or another mailbox passes on order emails, with the steps for each
- "From your emails" on the Orders page: orders, shipping, deliveries, cancellations, invoices, returns and refunds, with the sender. One press accepts, incomplete ones open the filled-in form
- The email itself is never saved, only the facts of the order. What is not about an order is dropped
- An invoice or credit note attached as a PDF is read on the server and moves to the documents of the order when the entry is accepted
- All emails about one order are one entry, and one press accepts all complete entries
- Reading improved with the owner's real emails and PDFs of one shop: reduced prices, article numbers, sizes and colours, credit notes, the fee for a return
- Colours such as "cremefarben" no longer count as a cream when the category is guessed, and more clothes are known
- The shop's own pictures of the products, which its email names, become the photos of the right products after accepting
- Every product of an order shows its delivery, invoice, return, refund and credit note. A credit note is a kind of document of its own
- The receiving service can send its password as `Authorization: Bearer`, because CloudMailin no longer takes one in the address
- A mail passed on by hand is also noticed without “Fwd” in its subject, so the person's own address is not noted as the sender
- Needs a receiving service, until then Settings says that it is not connected yet

### Stage 3, the orders, 27 and 28 December 2026

**Added**
- Real photos instead of the white models. A picture copied from a shop is pasted into the order and framed like all others. The sample orders have licensed catalogue photos
- The photo of a product comes from the shop's page when the person gives the link. Where a shop does not allow that, the app says so and the picture is pasted
- Orders are grouped: return or refund open, still to come, done
- Own photos of products, only for the owner, also in the export
- Pictures or list, and a visible choice for sorting, also from the lowest price
- Order number in the list, copied with one click, and the invoice one click away
- On the order page: invoice, delivery, return and refund at a glance with the way on, a printed receipt with the products, the time of the last change

**Changed**
- The name of the product comes first, the shop below it
- The object travels from the list to the order page and back
- The order form on a phone has one bar at the bottom instead of two

### Messages to shops, 27 December 2026

**Added**
- "Send email": the message to the shop leaves from the app, to the right address, with a copy to you. Needs a mail provider, until then the finished message opens in your email program with the address filled in
- Addresses of 19 shops, read on their own pages. Withdrawals go to a shop's own address for them where it has one
- When a message was sent, and to whom. The export contains it too
- A written withdrawal can also be sent where the shop's own return is the usual way

**Changed**
- The picture and its light on the overview are there every time the page opens

### Stage 2, the overview, 27 December 2026

**Added**
- Our own picture of a front door behind the overview, by day and in the evening. The light changes once when the page opens
- Figures for deliveries on the way, money to come back and spending for 1, 3, 6 or 12 months, with bars that carry their amounts
- The last change, missing invoices and the document added last
- For money that is late: that its day is estimated, and from what

**Changed**
- The overview fills the window on a computer and no longer scrolls

**Removed**
- The first attempt with purchases as 3D parcels, five views and time that could be pulled ahead. It was online for a few hours

### Stage 1, second round: the landing page as a film, 27 December 2026

**Added**
- First screen as a drive of the camera: a parcel on the doorstep, scrolling goes closer, it opens, and deadline, refund, invoice and warranty rise out of it. Own renderings, a set for wide windows and one for phones
- A sentence whose words light up, a close-up that opens wide, and the same door in the evening at the end
- GSAP for the movements, Lenis for gliding scrolling with the mouse wheel, three adapted components of React Bits. Only on the landing page
- Further down a book opens and turns its pages while the page scrolls, one double page for each thing one buys along. A click turns a page, dragging turns the book
- The six notes give way to the mouse and can be picked up and thrown. A light follows the mouse over the door in the evening
- With "reduce motion", a data saver or without scripts one still picture stands there

**Changed**
- The film moves with every pixel of scrolling instead of jumping from picture to picture, and the side flaps no longer cut through the front one
- The film has more than twice as many pixels and stays sharp while it moves. The example purchase on the landing page is a backpack
- The parcel made of CSS stands on the login only

### Stage 1, design basis and frame, 27 December 2026

**Added**
- Landing page with a parcel in 3D that opens, turns and shows what belongs to a purchase, and six notes that become one entry while the page scrolls
- A line drawing of an empty parcel for empty lists and wrong addresses

**Changed**
- White is the standard, also on a dark device. "Dark" and "System" can be chosen in the settings
- New colours, new font (Instrument Sans), three heights, round line ends, status as a soft badge
- The app is a white sheet on a frame. The menu marks the open page clearly. On phones the bar floats
- The note about sample data stands at the top of every page
- Dialogs and menus also close with a movement

### Online for the owner, 27 December 2026
- Database and app run in Frankfurt, closed to everyone else

### The second version, 27 December 2026

**Added**
- Adding an order with four answers, drafts, and reading PDF invoices or pasted text on the device without AI
- "What can I do now?" on every order, a page for when something is wrong, six messages to shops in German and English
- Refunds in parts, corrected amounts, money back without a return, calendar file for a deadline
- Estimated rights when something breaks, with source
- Return date check without an account, and a page for each of 29 shops
- Legal notice and contact page that say what is still missing, share image, a real page for wrong addresses
- Login on top of the page when a session ends, so nothing typed is lost
- Daily limits for AI per person and for everybody

**Changed**
- Overview: one sentence and five weeks on one line instead of cards
- One rule for all lines: dark is past, colour is left, a ring is estimated
- Search finds every word in any order, also in documents, and says why something was found
- A price or date that nobody gave is shown as unknown, never as 0,00 or today
- The 14-day withdrawal period also counts as the minimum for a person's own shop rule
- Files go straight to storage, up to 10 MB each, 500 files and 100 MB per person
- Session cookies cannot be read by scripts, scripts need a nonce

**Fixed**
- A purchase, a credit or an upload sent twice is saved once
- Changes made in two windows no longer overwrite each other
- Deleting an account also removes files that no entry mentions
- A second person who logs in on an open page gets their own page
- Reminders that broke off while sending are sent by the next run
- 142 texts

### Added, 27 December 2026
- Private repository on GitHub, all checks run there
- Export as one zip with all records and every uploaded file
- The app can be installed on phone and computer and has its own page without a connection
- Error reports without personal data
- Return periods of 29 shops from their own pages, with link, day and exceptions
- Longer periods that shops announce, such as before Christmas, for five shops
- German version of the whole app, the landing page, the emails and the sample purchases, with a switch in the footer and in Settings
- Account emails in German and English whose links also work on another device
- Different budgets for single months, entered together, up to a year ahead
- Email reminders for return dates and late refunds, off until chosen, with a link to stop them
- Search from anywhere with Ctrl or Cmd and K
- Own return rules and website for a shop
- Suggested categories while typing and when AI reads an invoice
- Open return dates and new documents on the overview
- The line of an order grows from the list into its page, a sliding marker in the sidebar
- Check for unused code, Supabase's database check, one more reviewed skill, 45 more tests

### Changed, 27 December 2026
- The database limits what the server key may read
- Switches in Settings react at once
- The start page is German, English lives at `/en`

### Fixed, 27 December 2026
- Questions and answers in Ask OWNLY were not saved, so an earlier conversation opened empty
- Wrong return periods at toom, ASOS and IKEA
- A period from the order date could look over although the withdrawal period was still running
- A document added after midnight showed the day before

### Added, 26 December 2026
- Research on market, 20 products, personas, opportunities and positioning
- Product, design, architecture, security, operations and marketing documents
- Database with access rules, functions and first shop data
- Landing page, account, first steps, overview, orders, deliveries, returns, documents, warranties, spending, assistant, settings
- Sample purchases that can be removed
- Interfaces for Anthropic and DHL, off without a key
- 158 automatic tests and a workflow for GitHub
- Four reviewed external Claude Code skills and one for this project
