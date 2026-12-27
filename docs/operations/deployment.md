# Going online

The database is online, the app is not. Steps marked "owner" need the account of the person the project belongs to.

## Before real people

The list in [data protection](../security/data-protection.md#open-before-launch), the high gap in [security](../security/security-model.md#known-gaps), a reader for the German texts. A closed test with people you know can happen earlier, as long as they know that it is a test.

## 1. Supabase

The project `ownly-ai` (`ycyoivrbjfaqyuzldrdo`) is in Frankfurt, on the free plan, empty. The first eight migrations are applied. **The five from `20261227200000` on are still missing there** and have to be applied before the app goes online. Missing and new migrations: `npx supabase link --project-ref ycyoivrbjfaqyuzldrdo`, `npx supabase db push`. Never change tables in the dashboard.

These settings are not transferred by `db push`. The owner sets them once, with `supabase/config.jsonc` as the model:

1. [Addresses](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/url-configuration): the site address, and `https://<domain>/**` as allowed redirect
2. [Sign in](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/providers): confirm email on, password length 10
3. [Email templates](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/templates), see below, and an own mail sender. The built-in one only reaches members of the Supabase team
4. Switch off writing sign-in logs to the database, they hold addresses and are not needed

Before the first real user: Pro plan, because of backups and because the free plan pauses unused projects.

**Account emails:** copy the subjects from `supabase/config.jsonc` and the texts from `supabase/templates/` into the templates "Confirm signup" and "Reset password". Each file holds both languages, the account's language decides. Supabase's standard texts are English and their links only work in the browser that asked for them. Test sign up and password reset right after that.

## 2. Hosting

With Vercel (owner: connect GitHub in the [account settings](https://vercel.com/account/authentication) and allow the [Vercel app](https://github.com/apps/vercel/installations/new) for this repository only): project `ownly-ai`, region `fra1`, protection for all deployments until the public start, then the variables. The free plan is only for private, non-commercial use. With a server: `npm ci && npm run build && npm start` behind a proxy with HTTPS that passes on the `Host` header.

**Email reminders:** set `SUPABASE_SECRET_KEY`, `CRON_SECRET` (at least 16 random characters), `SMTP_URL` and `MAIL_FROM`. `vercel.json` calls the job daily at 7:00 UTC. With another host, call `/api/jobs/reminders` once a day with `Authorization: Bearer <CRON_SECRET>`. Until all four are set, the switch in Settings is off and says why. The sender's domain needs SPF, DKIM and DMARC, otherwise mails land in spam.

Use a second Supabase project for previews. Never the live data.

## 3. After every release

1. Sign up, add an order, start a return, upload a file, delete the account.
2. Look at the logs for error codes.
3. To go back: the host's earlier version. Migrations are not undone, so write them so that the earlier version still works.

## Backups

Pro keeps daily copies for seven days. **Files in storage are not part of the database copy.** Decide on a second copy before people trust the app with their only invoice. Practise a restore once.

## Error reports

Errors that nobody handled, on the server and in the browser, are counted in `private.error_reports`. No key can read it through the API. In the SQL editor of Supabase:

```sql
select last_seen, hits, side, name, place, frames, release from private.error_reports order by last_seen desc;
```

`place` is the page without ids, `frames` are positions in the built files of that release. The host's own log also shows the message of server errors, so keep access to it as small as access to the database.
