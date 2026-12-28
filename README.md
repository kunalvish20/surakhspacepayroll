# Surakshape

Surakshape is a manual branch payment CRM built with React, Vite, Supabase Auth, and PostgreSQL. It records pay-ins, payouts, commissions, branches, and an audit trail. It does not move or verify bank funds.

## Access

| Role | Access |
|---|---|
| Admin | Create, edit, deactivate, and delete user accounts; full branch, pay-in, payout, commission, and audit access. |
| Principal | Full financial and branch management, including edit and delete. Cannot manage user accounts. |
| Teacher | Create recorded pay-ins and payouts in their assigned branch; view branch records. Cannot edit or delete existing records or change commission. |
| Student | View only pay-ins assigned to their account. Cannot create, edit, or delete records. |

Accounts with linked payments or audit history cannot be deleted because those records must retain their actor. Deactivate those accounts in **Users** instead. Branches with payments or assigned users must likewise be deactivated. A pay-in deletion that would make the recorded branch balance negative is blocked.

## Website domain

The public site address is **https://surakshape.com/**. Attach this custom domain to the hosting project and point its DNS records there before using it in production. The internal Supabase Auth alias domain remains `paydesk.example` so existing usernames keep working; it is not the website address.

## Run locally

Use Node.js 22 and run `npm install` then `npm run dev`. Without Supabase credentials, development uses fictional demo data. Demo logins are `admin`, `principal`, `teacher`, and `student`, each with password `demo-<username>`. Demo data lives in browser storage and must not contain real payment information.

## Set up Supabase

1. Copy [supabase/setup.sql](supabase/setup.sql) to `supabase/setup.local.sql` (git-ignored) and set the three passwords at the top. Paste it into the Supabase SQL Editor and run it. This one file creates or upgrades every table, policy and function and the `principal`, `teacher` and `student` logins. It works on new and existing projects and can be run again; each run resets those three passwords and signs those accounts out.
2. Copy `.env.example` to ignored `.env.local`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEMO_MODE=false`, and `VITE_LOGIN_DOMAIN=paydesk.example`. The login domain is an internal Auth alias, not a website URL. It must match `login_domain` in the SQL file. Set the same four values in the hosting project.
3. Disable public sign-ups in Supabase Auth.
4. Optional, for the Admin **Users** page: set `SUPABASE_SERVICE_ROLE_KEY` and the password variables in `.env.local`, run `npm run setup:users` to create the `admin` account, then deploy the function with `supabase functions deploy manage-users` (secret `LOGIN_DOMAIN` if you changed the domain; keep JWT verification on). Remove the service role key and passwords from `.env.local` afterwards. Never put the service key in a `VITE_` variable.
5. Run `npm test` and `npm run build`.

Admin creates more accounts from **Users**. Accounts using the internal alias can sign in with a username or their full alias email. Accounts provisioned with another email sign in with that full email. Usernames have 3–32 characters, start with a letter, and allow lowercase letters, numbers, dots, underscores, and hyphens. Passwords are managed by Supabase Auth. Changing or resetting a password is available in the Admin user editor; there is no email reset flow for the internal aliases.

## Accounting

Amounts are stored as integer paise. Commission is in basis points (300 = 3%). A payout's default commission is copied when it is recorded; editing a branch default does not change older payouts. Ledger balance is recorded pay-ins minus gross recorded payouts. Pending and void records do not affect totals. Payouts cannot exceed the recorded branch balance. This ledger is an internal accounting record, not a bank balance.

Database RLS limits reads, and SECURITY DEFINER RPCs check the signed-in profile, active status, role, and branch. Direct writes to financial tables and profiles are revoked from browser users. The Admin user-management Edge Function verifies the caller's JWT and active Admin profile before using the service role key server-side. Test those server-side checks with real user tokens; hidden buttons alone are insufficient.
