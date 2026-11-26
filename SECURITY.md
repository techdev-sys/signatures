# Signatures Security Model

Signatures uses defense in depth: every client authenticates, the Express API
authorizes the actor and validates business rules, and PostgreSQL Row Level
Security (RLS) restricts the rows available to that identity.

## Trust boundaries

- Browser and mobile apps are untrusted. A hidden button is not authorization.
- Bearer tokens identify the current Supabase Auth user.
- Roles and branch assignments live in protected `app_metadata`, never editable
  user metadata or client request bodies.
- Customer IDs, driver IDs, branch IDs, prices, totals, earnings, and state
  transitions are resolved or validated by the server.
- The Supabase secret/service-role credential is backend-only. Normal customer,
  staff, and driver operations use a Supabase client carrying the user's JWT so
  RLS remains active.

## Roles

| Role | Scope |
| --- | --- |
| Customer | Own profile, orders, and associated delivery tracking |
| Driver | Own driver record, eligible requests for their branch, assigned deliveries, and own earnings |
| Branch staff | Operational orders, drivers, and deliveries for their assigned branch |
| Branch manager | Branch staff access plus menu and branch availability management for their assigned branch |
| Owner/Admin | Explicit business-wide administrative endpoints |

## Controls implemented

- JWT authentication for customers, drivers, branch staff/managers, and admins.
- Server-derived customer, driver, branch, and role identity.
- Strict Zod request schemas and a 100 KB JSON body limit.
- Controlled CORS, Helmet security headers, request IDs, and API/auth rate limits.
- Server-authoritative menu pricing, totals, delivery earnings, and assignments.
- Explicit order and delivery state-transition rules in TypeScript and database triggers.
- Audit events for order creation, menu/branch changes, staff/driver provisioning,
  delivery requests, acceptance, and delivery progress.
- Generic production errors; detailed provider/database errors remain server-side.
- RLS policies and least-privilege grants in
  `supabase/migrations/20261104101400_security_foundation.sql`.
- Automated authorization and transition tests in
  `backend/tests/security-foundation.test.ts`.

## Applying the database security migration

The migration must be reviewed and applied to the intended Supabase project
before the RLS layer is active. Never apply it blindly to production.

```powershell
cd C:\Users\hp\Desktop\Signatures
npx.cmd supabase db push
```

Use a linked Supabase CLI project or the Supabase migration workflow used by the
team. Afterwards, test with separate accounts for two customers, two branches,
and two drivers. Verify both allowed access and denied cross-account access.

## Secrets

- Keep `.env` files out of Git.
- Never put `SUPABASE_SECRET_KEY`, a service-role key, database passwords,
  payment secrets, or provider secrets in a frontend environment variable.
- Rotate a credential immediately if it appears in logs, chat, a commit, or a
  built frontend bundle; deleting it from the latest commit is not sufficient.
- Use deployment-platform secret storage in production and HTTPS at the edge.

## Reporting

Do not open a public issue containing credentials or customer data. Notify the
repository owners privately with the affected endpoint, time, and reproduction
steps, and rotate any potentially exposed secret.

