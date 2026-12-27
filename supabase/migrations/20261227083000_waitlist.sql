-- Waitlist signups for the My Light coming-soon page.
-- Apply this in the Supabase SQL editor (or `supabase db push`) after choosing a project.
-- Do not grant anon/authenticated access: the Vercel function writes with the secret key.

create table if not exists public.waitlist_signups (
  id bigint generated always as identity primary key,
  email text not null,
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint waitlist_signups_email_key unique (email),
  constraint waitlist_signups_email_normalized check (
    email = lower(btrim(email))
    and char_length(email) between 3 and 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  )
);

comment on table public.waitlist_signups is
  'Launch-update emails collected from mylight.life. Emails are stored trimmed and lowercased.';
comment on column public.waitlist_signups.consented_at is
  'Server timestamp when the visitor agreed to receive My Light launch updates by email.';

alter table public.waitlist_signups enable row level security;
alter table public.waitlist_signups force row level security;

-- Default privileges on some projects grant ALL on new public tables.
-- Revoke first so GRANT is not additive with leftover ALL rights.
revoke all on table public.waitlist_signups from public, anon, authenticated, service_role;
grant select, insert on table public.waitlist_signups to service_role;

-- No policies for anon or authenticated: RLS denies those roles even if a grant is added later.
-- The secret / service_role key bypasses RLS and is used only by the Vercel function.
