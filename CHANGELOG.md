# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com).

## Unreleased

### Stage 2, the overview, 27 December 2026

**Added**
- Every purchase as a parcel in 3D that flies to its new place when another view is chosen, opens when it is pressed, and can be reached with the keyboard through the list
- Five views: up next, deliveries, returns and money, spending, documents. The address keeps the choice
- Time that can be pulled ahead: which return windows end until then, which parcels and which money should have come
- Spending for 1, 3, 6 or 12 months with every purchase behind the sum, latest changes, recently added documents
- For every expected day where it comes from: worked out, entered or from the carrier
- An example parcel for accounts without a purchase

**Changed**
- The overview fills the window on a computer and no longer scrolls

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
