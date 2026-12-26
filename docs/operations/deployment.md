# Going online

Nothing has been deployed. These steps have not been carried out, so expect small differences.

## Before real people

The list in [data protection](../security/data-protection.md#open-before-launch), the high gap in [security](../security/security-model.md#known-gaps), German texts, checked return periods. A closed test with people you know can happen earlier, as long as they know that it is a test.

## 1. Supabase

1. New project, region **Frankfurt (eu-central-1)**. The region cannot be changed later.
2. `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`. This applies the migrations. Never change tables in the dashboard.
3. Authentication: site address and `https://<domain>/**` as allowed redirect, **confirm email on**, password length 10, own mail sender.
4. Compare the settings with `supabase/config.jsonc`. They are not transferred by `db push`.
5. Database, Advisors: no warnings about access rules.
6. Pro plan before the first real user, because of backups and the pause on the free plan.

**Email links:** with Supabase's standard texts a link only works in the browser that asked for it. People often open mails on another device, so change the link in the templates "Confirm signup" and "Reset password":

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm</a>
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/update-password">New password</a>
```

The app understands both kinds. Test sign up and password reset right after that.

## 2. Hosting

With Vercel: import the repository, set the variables, region `fra1`, connect the domain. With a server: `npm ci && npm run build && npm start` behind a proxy with HTTPS that passes on the `Host` header.

**Email reminders:** set `SUPABASE_SECRET_KEY`, `CRON_SECRET` (at least 16 random characters), `SMTP_URL` and `MAIL_FROM`. `vercel.json` calls the job daily at 7:00 UTC. With another host, call `/api/jobs/reminders` once a day with `Authorization: Bearer <CRON_SECRET>`. Until all four are set, the switch in Settings is off and says why. The sender's domain needs SPF, DKIM and DMARC, otherwise mails land in spam.

Use a second Supabase project for previews. Never the live data.

## 3. After every release

1. Sign up, add an order, start a return, upload a file, delete the account.
2. Look at the logs for error codes.
3. To go back: the host's earlier version. Migrations are not undone, so write them so that the earlier version still works.

## Backups

Pro keeps daily copies for seven days. **Files in storage are not part of the database copy.** Decide on a second copy before people trust the app with their only invoice. Practise a restore once.
