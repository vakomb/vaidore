-- v57 (Vaido sprendimas): atsiliepimus rašyti gali visi ir visada - svečiai ir prisijungę, ne tik po užsakymo.
-- Rašoma tik per serverį (Edge Function shop/review: apsauga nuo šlamšto, riba pagal IP maišą), skelbiama tik po peržiūros
-- administravime. „Patvirtintas pirkėjas“ - automatiškai, jei rastas apmokėtas užsakymas su ta preke (order_id), arba
-- administratoriaus sprendimu. Administratorius gali priskirti kitą prekę (product_id).

alter table public.reviews alter column verified set default false;
alter table public.reviews add column if not exists lang text not null default 'lt';
alter table public.reviews drop constraint if exists reviews_lang_check;
alter table public.reviews add constraint reviews_lang_check check (lang in ('lt', 'en'));
alter table public.reviews add column if not exists order_id uuid references public.orders (id) on delete set null;
alter table public.reviews add column if not exists updated_at timestamptz;
create index if not exists reviews_status_idx on public.reviews (status, created_at desc);

-- Tiesiogiai (per REST) niekas nebeįrašo - tik serveris (service role, RLS netaikoma)
drop policy if exists "reviews: rašo tik pirkę" on public.reviews;

-- Privatūs duomenys (el. paštas, IP maiša) - atskirai, mato tik administratorius
create table if not exists public.review_private (
  review_id uuid primary key references public.reviews (id) on delete cascade,
  email text check (email is null or char_length(email) <= 254),
  ip_hash text,
  created_at timestamptz not null default now()
);
alter table public.review_private enable row level security;
drop policy if exists "review_private: mato administratorius" on public.review_private;
create policy "review_private: mato administratorius" on public.review_private for select to authenticated using ((select public.is_admin()));
create index if not exists review_private_ip_idx on public.review_private (ip_hash, created_at desc);

-- Pakeitimo laikas (administratorius keičia prekę, patvirtinimą, būseną)
create or replace function public.vd_reviews_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists reviews_touch on public.reviews;
create trigger reviews_touch before update on public.reviews for each row execute function public.vd_reviews_touch();
