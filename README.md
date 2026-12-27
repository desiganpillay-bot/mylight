# My Light

Coming-soon page for [mylight.life](https://www.mylight.life). The notify form posts to a Vercel Function, which stores emails in Supabase.

## Environment variables

Set these in Vercel for **Preview** and **Production**:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (preferred) or `SUPABASE_SERVICE_ROLE_KEY` (legacy)

Copy `.env.example` for local names only. Do not commit secret values.

## Database

The owner applies `supabase/migrations/20261227083000_waitlist.sql` in the chosen Supabase project. This repo does not run that migration.

## Tests

```bash
npm install
npm test
npm run preview:local
```
