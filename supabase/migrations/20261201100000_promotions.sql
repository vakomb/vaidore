-- v38: nuolaidos ir marketingas (administravime - skiltis „Nuolaidos“, src/scripts/admin/17-promos.js).
-- Skaičiavimas - supabase/functions/_shared/promo.js (tas pats kodas parduotuvėje ir serveryje; kainas tikrina serveris).
-- kind: tiers (pakopos pagal kiekį, pvz. kvapo rinkinys), bundle (grupės po N), percent, amount, gift (dovana), ship (nemokamas pristatymas).
-- Kodo nuolaidos (code) viešai nematomos: parduotuvė jas gauna tik įvedus kodą (shop/promo), serveris tikrina pats.

create table if not exists public.promotions (
  id text primary key default substr(md5(random()::text || clock_timestamp()::text), 1, 10),
  "on" boolean not null default true,
  kind text not null check (kind in ('tiers', 'bundle', 'percent', 'amount', 'gift', 'ship')),
  name text not null default '',
  label text not null default '',
  code text,
  min_total numeric(10, 2) not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer,
  used integer not null default 0,
  stack boolean not null default false,
  sort integer not null default 0,
  rule jsonb not null default '{}'::jsonb,
  i18n jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists promotions_code_key on public.promotions (upper(code)) where code is not null and code <> '';
drop trigger if exists promotions_touch on public.promotions;
create trigger promotions_touch before update on public.promotions for each row execute function public.touch_updated_at();

alter table public.promotions enable row level security;
-- Visi mato tik įjungtas nuolaidas be kodo (kodai - tik administratoriui ir serveriui)
drop policy if exists "promotions: visi mato be kodo" on public.promotions;
create policy "promotions: visi mato be kodo" on public.promotions for select
  using ("on" and coalesce(code, '') = '');
drop policy if exists "promotions: admin keičia" on public.promotions;
create policy "promotions: admin keičia" on public.promotions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Panaudojimų skaičius - tik serveris (po apmokėto užsakymo įrašymo, vieną kartą)
create or replace function public.vd_promo_used(ids text[]) returns void
language sql security definer set search_path = '' as $$
  update public.promotions set used = used + 1 where id = any(ids);
$$;
revoke all on function public.vd_promo_used(text[]) from public, anon, authenticated;

-- Pradinė nuolaida: kvapo rinkinys - kuo daugiau to paties kvapo formų, tuo didesnė nuolaida (keičiama administravime)
insert into public.promotions (id, "on", kind, name, label, sort, rule, i18n)
values (
  'kvapo-rinkinys', true, 'tiers', 'Kvapo rinkinys', 'Kvapo rinkinys', 1,
  '{"group":"scent","distinct":"product","tiers":[{"n":2,"pct":5},{"n":3,"pct":10},{"n":4,"pct":15},{"n":5,"pct":20}]}'::jsonb,
  '{"en":{"label":"Scent set"}}'::jsonb
)
on conflict (id) do nothing;
