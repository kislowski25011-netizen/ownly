# Setup

## You need

- Node.js 22 (`.nvmrc`)
- Docker, for the local database
- Nothing else. No account at any provider is needed for local work.

## First start

```bash
npm ci
npm run db:start          # starts Supabase in Docker and applies all migrations. First time: some minutes
cp .env.example .env.local
npm run db:status         # copy "Publishable" into NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev               # http://localhost:3000
```

Create an account in the app and choose "Look around first" for sample purchases. Mails (password reset) arrive at http://127.0.0.1:54324, nothing is really sent.

## Variables

| Name | Needed | Secret | Meaning |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | no | Address of the Supabase project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | no | Public key. Access is decided by the rules in the database |
| `NEXT_PUBLIC_SITE_URL` | yes | no | Address of the app, used in emails and for search engines |
| `ANTHROPIC_API_KEY` | no | **yes** | Switches on AI for people who agree |
| `OWNLY_AI_MODEL` | no | no | Default `claude-opus-5-6` |
| `OWNLY_AI_DAILY_PER_PERSON`, `OWNLY_AI_DAILY_TOTAL` | no | no | AI calls per day, default 20 and 200 |
| `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `OPERATOR_EMAIL` and four more | before launch | no | Who runs the site, see `.env.example` |
| `DHL_API_KEY` | no | **yes** | Live DHL status |
| `SUPABASE_SECRET_KEY` | for reminders | **yes** | Skips the access rules. Only the reminder job uses it |
| `CRON_SECRET` | for reminders | **yes** | Protects the job and signs the unsubscribe links |
| `SMTP_URL`, `MAIL_FROM` | for reminders | **yes** | Mail provider and sender. Locally `smtp://127.0.0.1:54325` |

Never give the secret ones a name that starts with `NEXT_PUBLIC_`, because those reach the browser. Try the reminders locally: switch them on in Settings, then `curl -H "Authorization: Bearer <CRON_SECRET>" localhost:3000/api/jobs/reminders`.

## Daily work

| Command | Does |
|---|---|
| `npm run dev` | Start for development |
| `npm run check` | Types, lint, unit tests |
| `npm run unused` | Finds files, exports and packages nobody uses |
| `npm run db:check` | Supabase's own check for security and speed |
| `npm run format` | Checks formatting. `npx prettier --write src tests` repairs it |
| `npm run test:integration` | Access rules and workflows against the local database |
| `npm run build && npm run test:e2e` | Journeys in the browser |
| `npm run db:reset` | Empties the local database and applies all migrations. **Deletes local data** |
| `npm run db:types` | Writes the database types for TypeScript |
| `npm run db:stop` | Stops the database |

## AI

1. Create a key in the [Anthropic Console](https://platform.claude.com) and set a monthly limit there.
2. Put it into `.env.local` as `ANTHROPIC_API_KEY` and start again.
3. In the app: Settings, AI, allow.
4. Read [the open checks](../architecture/ai.md#tests).

## DHL

Register at developer.dhl.com, create an app with "Shipment Tracking - Unified", set `DHL_API_KEY`. "Refresh" then appears on DHL parcels.

## If it does not start

| What you see | Cause |
|---|---|
| "OWNLY AI is missing configuration" | A required variable is missing in `.env.local` |
| Login does nothing, errors about the connection | The database is not running: `npm run db:start` |
| Playwright does not find a browser | `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM` to an installed one |
| Port 54322 is in use | Another Supabase is running: `npx supabase stop --all` |
