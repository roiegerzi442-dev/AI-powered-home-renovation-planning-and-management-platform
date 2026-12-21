# OPERATIONS

## Environments & variables (Vercel → Project → Settings → Environment Variables)
| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production (+Preview) | Public by design |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production (+Preview) | Supabase *publishable* key. Public by design; RLS protects data |
| `SUPABASE_SERVICE_ROLE_KEY` | not used yet | If ever needed: server-only, never `NEXT_PUBLIC_` |

`NEXT_PUBLIC_*` values are baked in at **build** time → after changing them, redeploy **without build cache**.
The app currently uses **no external AI API** (no key needed). Document reading (PDF/OCR) runs in the user's browser.

## Database (Supabase → SQL Editor, in this order, once each)
`0001_schema` → `0002_auth_profile_trigger` → `0003_grants` → `0004_quote_item_note` → `0005_storage` → `0006_marketplace`.
Never re-run 0001. Review each file before running; they are unverified against every possible project state.

## First admin
```sql
update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```
Admins verify contractors from `/admin`. The "verified" badge is shown only after this manual step.

## Health & monitoring
- `GET /api/health` → `{status:"ok"}`; point an uptime monitor (UptimeRobot, Better Stack…) at it.
- Vercel → Deployments shows build status; Supabase → Logs shows API/auth/storage errors.
- Logs must never contain addresses, photos, plan/quote content or tokens.

## Backups
Supabase free plan has no point-in-time recovery. Before real users: upgrade to a plan with daily backups, or schedule `pg_dump`.
Storage files (plans, photos) are NOT in database backups — back them up separately.

## Email
Supabase's built-in mailer is heavily rate-limited and lands in spam. Before launch: Authentication → SMTP Settings → custom SMTP (Resend/Postmark/SES),
then re-enable **Confirm email**. Set **Site URL** and **Redirect URLs** to the production domain.

## Incident checklist
1. `/api/health` and Vercel status. 2. Last deployment (roll back: Deployments → previous → Promote). 3. Supabase status + Logs.
4. Login failing → Authentication → Users / Logs; check env vars were built in (redeploy without cache).
5. Permission errors (`42501`, RLS) → re-check migrations 0003 and 0006 ran; never "fix" by disabling RLS.

## Known limitations
No automated backups/alerts, no rate limiting on auth beyond Supabase's, no email notifications, RLS only tested through unit logic + manual two-account checks.
