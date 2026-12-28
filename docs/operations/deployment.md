# Going online

Both the database and the app are online, the app for the owner only. Steps marked "owner" need the account of the person the project belongs to.

## Before real people

The list in [data protection](../security/data-protection.md#open-before-launch), the high gap in [security](../security/security-model.md#known-gaps), a reader for the German texts. A closed test with people you know can happen earlier, as long as they know that it is a test.

## 1. Supabase

The project `ownly-ai` (`ycyoivrbjfaqyuzldrdo`) is in Frankfurt, on the free plan, with all migrations applied. New migrations, always before the app that needs them: `npx supabase link --project-ref ycyoivrbjfaqyuzldrdo`, `npx supabase db push`. Never change tables in the dashboard.

These settings are not transferred by `db push`. The owner sets them once, with `supabase/config.jsonc` as the model:

1. [Addresses](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/url-configuration): the site address, and `https://<domain>/**` as allowed redirect
2. [Sign in](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/providers): confirm email on, password length 10
3. [Email templates](https://supabase.com/dashboard/project/ycyoivrbjfaqyuzldrdo/auth/templates), see below, and an own mail sender. The built-in one only reaches members of the Supabase team
4. Switch off writing sign-in logs to the database, they hold addresses and are not needed

Before the first real user: Pro plan, because of backups and because the free plan pauses unused projects.

**Account emails:** copy the subjects from `supabase/config.jsonc` and the texts from `supabase/templates/` into the templates "Confirm signup" and "Reset password". Each file holds both languages, the account's language decides. Supabase's standard texts are English and their links only work in the browser that asked for them. Test sign up and password reset right after that.

## 2. Hosting

The Vercel project `ownly-ai` is linked to this repository: region `fra1`, Node.js 22, protection for all deployments including the main address until the public start, and the three required variables. The free plan is only for private, non-commercial use. With a server: `npm ci && npm run build && npm start` behind a proxy with HTTPS that passes on the `Host` header.

**Email reminders:** set `SUPABASE_SECRET_KEY`, `CRON_SECRET` (at least 16 random characters), `SMTP_URL` and `MAIL_FROM`. `vercel.json` calls the job daily at 7:00 UTC. With another host, call `/api/jobs/reminders` once a day with `Authorization: Bearer <CRON_SECRET>`. Until all four are set, the switch in Settings is off and says why. The sender's domain needs SPF, DKIM and DMARC, otherwise mails land in spam.

**Messages to shops:** need only `SMTP_URL` and `MAIL_FROM`, and a new deployment afterwards. `vercel.app` cannot be a sender, a domain of our own is needed. Look at a mail to an address of your own before the first real shop.

**Orders from emails:**

1. Create a free account at CloudMailin. It gives an address such as `<id>@cloudmailin.net`.
2. In Vercel set `MAIL_IN_ADDRESS` to `<id>+{code}@cloudmailin.net`, with the braces, and `MAIL_IN_SECRET` to at least 24 random characters. Deploy again.
3. As long as the Vercel protection is on, create a [bypass for automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation). Whoever has that value gets past the Vercel login, the login of the app stays.
4. In CloudMailin choose the format "JSON (Normalized)" and the target `https://ownly-ai.vercel.app/api/mail/incoming?x-vercel-protection-bypass=<value>`. CloudMailin no longer accepts a password in the target. Add the header `Authorization` with the value `Bearer <MAIL_IN_SECRET>` on the page of the address.
5. Create an address in Settings and forward one order mail to it.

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
