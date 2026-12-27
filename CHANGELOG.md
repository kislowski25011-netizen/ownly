# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com).

## Unreleased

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
