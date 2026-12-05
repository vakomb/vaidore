-- v71: augimo įrankiai (Rinkodara → Augimo įrankiai; supabase/functions/_shared/growth.js)
-- Kiekvienas užsakymas gauna po vieną prašymą parašyti atsiliepimą ir vieną priminimą papildyti
alter table public.orders add column if not exists review_mail_at timestamptz;
alter table public.orders add column if not exists refill_mail_at timestamptz;
create index if not exists orders_review_mail_idx on public.orders (shipped_at) where review_mail_at is null;
create index if not exists orders_refill_mail_idx on public.orders (created_at) where refill_mail_at is null;

-- Atsisakiusieji priminimų ir pasiūlymų laiškų (nuoroda kiekviename laiške) - rašo tik serveris, mato administratorius
create table if not exists public.mail_optout (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.mail_optout enable row level security;
drop policy if exists "mail_optout: mato administratorius" on public.mail_optout;
create policy "mail_optout: mato administratorius" on public.mail_optout for select to authenticated using ((select public.is_admin()));

-- Kas valandą vykdomų laiškų paleidimų žurnalas (administravime - „paskutinį kartą veikė“)
create table if not exists public.growth_runs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  result jsonb not null default '{}'
);
alter table public.growth_runs enable row level security;
drop policy if exists "growth_runs: mato administratorius" on public.growth_runs;
create policy "growth_runs: mato administratorius" on public.growth_runs for select to authenticated using ((select public.is_admin()));
