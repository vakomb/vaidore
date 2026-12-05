-- v71: rinkos su atskirais domenais - Lietuvos (vaidore.lt), Europos (vaidore.com), JK (vaidore.co.uk).
-- Rinką nustato tik domenas (middleware.js). Kalba ir rinka - nepriklausomos. Bendras katalogas ir nuotraukos - vienas,
-- rinkai skiriasi tik tai, kas nustatyta jai: turinys (content - perrašo settings.data tais pačiais raktais, žr.
-- supabase/functions/_shared/market.js MK_CONTENT_KEYS), prekių matomumas ir kainos (market_products), nuolaidos
-- (promotions.markets), užsakymų žyma (orders.market). Suderinama atgal: be rinkos viskas veikia kaip anksčiau.
-- Esami nustatymai nukopijuojami į visas tris rinkas (EU - pagrindinė, LT ir UK - pradinis turinys), niekas netrinama.

-- ── Rinkos ───────────────────────────────────────────
create table if not exists public.markets (
  code text primary key check (code ~ '^[a-z]{2,8}$'),
  name text not null default '',
  domain text not null unique check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  aliases text[] not null default '{}',
  active boolean not null default false,
  sort integer not null default 0,
  default_locale text not null default 'en' check (default_locale ~ '^[a-z]{2}$'),
  locales text[] not null default '{lt,en}',
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  countries text[] not null default '{}',
  region text not null default '' check (region ~ '^([A-Z]{2})?$'), -- hreflang šalis (lt-LT, en-GB); tuščia - tik kalba (en)
  vat_rate numeric(5, 2) not null default 21 check (vat_rate >= 0 and vat_rate < 100),
  prices_incl_vat boolean not null default true,
  pricing jsonb not null default '{"rate":1,"round":"none"}'::jsonb,
  content jsonb not null default '{}'::jsonb,       -- paskelbtas turinys
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists markets_touch on public.markets;
create trigger markets_touch before update on public.markets for each row execute function public.touch_updated_at();
alter table public.markets enable row level security;
drop policy if exists "markets: visi mato" on public.markets;
create policy "markets: visi mato" on public.markets for select using (true);
drop policy if exists "markets: admin keičia" on public.markets;
create policy "markets: admin keičia" on public.markets for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Juodraštis (nepaskelbtas turinys) - mato tik administratorius; „Paskelbti“ perkelia jį į markets.content
create table if not exists public.market_drafts (
  market text primary key references public.markets (code) on update cascade on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
drop trigger if exists market_drafts_touch on public.market_drafts;
create trigger market_drafts_touch before update on public.market_drafts for each row execute function public.touch_updated_at();
alter table public.market_drafts enable row level security;
drop policy if exists "market_drafts: admin" on public.market_drafts;
create policy "market_drafts: admin" on public.market_drafts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Prekės rinkoje: paslėpta ir (ar) rankinės kainos { "33": { "price": 29.99, "was": 39.99 }, "sample": 3.49 }
create table if not exists public.market_products (
  market text not null references public.markets (code) on update cascade on delete cascade,
  product_id text not null references public.products (id) on update cascade on delete cascade,
  hidden boolean not null default false,
  prices jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (market, product_id)
);
drop trigger if exists market_products_touch on public.market_products;
create trigger market_products_touch before update on public.market_products for each row execute function public.touch_updated_at();
alter table public.market_products enable row level security;
drop policy if exists "market_products: visi mato" on public.market_products;
create policy "market_products: visi mato" on public.market_products for select using (true);
drop policy if exists "market_products: admin keičia" on public.market_products;
create policy "market_products: admin keičia" on public.market_products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── Kainos rinkai (TA PATI taisyklė kaip market.js mkRound / mkAuto / mkSizes) ─────────
create or replace function public.vd_mk_round(v numeric, mode text) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when v is null or round(v * 100) <= 0 then 0
    when mode = '99' then greatest(99, round(round(v * 100) / 100) * 100 - 1) / 100
    when mode = '49' then greatest(49, round(round(v * 100) / 50) * 50 - 1) / 100
    when mode = '0' then greatest(100, round(round(v * 100) / 100) * 100) / 100
    else round(v * 100) / 100
  end;
$$;
create or replace function public.vd_mk_price(base numeric, pricing jsonb, override numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when override is not null and override > 0 then round(override * 100) / 100
    when coalesce((pricing ->> 'rate')::numeric, 1) = 1 and coalesce(pricing ->> 'round', 'none') = 'none' then round(coalesce(base, 0) * 100) / 100
    else public.vd_mk_round(coalesce(base, 0) * coalesce(nullif((pricing ->> 'rate')::numeric, 0), 1), coalesce(pricing ->> 'round', 'none'))
  end;
$$;

-- ── Omnibus: kainų istorija kiekvienai rinkai (mažiausia kaina per 30 d. - vaizdas price_low30) ─────────
create table if not exists public.price_history (
  id bigserial primary key,
  market text not null,
  product_id text not null,
  ml numeric not null,
  price numeric(10, 2) not null,
  at timestamptz not null default now()
);
create index if not exists price_history_key_idx on public.price_history (market, product_id, ml, at desc);
alter table public.price_history enable row level security;
drop policy if exists "price_history: visi mato" on public.price_history;
create policy "price_history: visi mato" on public.price_history for select using (true);

-- Įrašo dabartines kainas (tik pasikeitusias) - visoms rinkoms ar vienai, visoms prekėms ar vienai
create or replace function public.vd_log_prices(p_market text default null, p_product text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.price_history (market, product_id, ml, price)
  select e.market, e.product_id, e.ml, e.price
  from (
    select m.code as market, p.id as product_id, (s ->> 'ml')::numeric as ml,
           public.vd_mk_price((s ->> 'price')::numeric, m.pricing,
             nullif(mp.prices -> ((s ->> 'ml')::numeric::text) ->> 'price', '')::numeric) as price
    from public.markets m
    cross join public.products p
    cross join lateral jsonb_array_elements(coalesce(p.sizes, '[]'::jsonb)) s
    left join public.market_products mp on mp.market = m.code and mp.product_id = p.id
    where (p_market is null or m.code = p_market) and (p_product is null or p.id = p_product)
      and coalesce((s ->> 'price')::numeric, 0) > 0
  ) e
  where e.price > 0 and e.price is distinct from (
    select h.price from public.price_history h
    where h.market = e.market and h.product_id = e.product_id and h.ml = e.ml
    order by h.at desc, h.id desc limit 1
  );
end $$;
revoke all on function public.vd_log_prices(text, text) from public, anon, authenticated;

create or replace function public.vd_log_prices_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'products' then
    if tg_op = 'INSERT' or new.sizes is distinct from old.sizes then perform public.vd_log_prices(null, new.id); end if;
  elsif tg_table_name = 'market_products' then
    perform public.vd_log_prices(new.market, new.product_id);
  elsif tg_table_name = 'markets' then
    if tg_op = 'INSERT' or new.pricing is distinct from old.pricing then perform public.vd_log_prices(new.code, null); end if;
  end if;
  return null;
end $$;
drop trigger if exists products_price_log on public.products;
create trigger products_price_log after insert or update of sizes on public.products for each row execute function public.vd_log_prices_trg();
drop trigger if exists market_products_price_log on public.market_products;
create trigger market_products_price_log after insert or update on public.market_products for each row execute function public.vd_log_prices_trg();
drop trigger if exists markets_price_log on public.markets;
create trigger markets_price_log after insert or update of pricing on public.markets for each row execute function public.vd_log_prices_trg();

-- Mažiausia kaina per paskutines 30 d. (įskaitant kainą, galiojusią 30 d. laikotarpio pradžioje)
create or replace view public.price_low30 with (security_invoker = true) as
select market, product_id, ml, min(price) as low
from (
  select market, product_id, ml, price from public.price_history where at >= now() - interval '30 days'
  union all
  (select distinct on (market, product_id, ml) market, product_id, ml, price
   from public.price_history where at < now() - interval '30 days'
   order by market, product_id, ml, at desc, id desc)
) x
group by market, product_id, ml;
grant select on public.price_low30 to anon, authenticated;

-- ── Nuolaidos ir užsakymai pagal rinką ───────────────
alter table public.promotions add column if not exists markets text[] not null default '{}'; -- tuščia - visose rinkose
alter table public.orders add column if not exists market text not null default 'eu';
alter table public.orders add column if not exists currency text not null default 'EUR';
alter table public.orders add column if not exists domain text;
create index if not exists orders_market_idx on public.orders (market, created_at desc);

-- Užsakymo įrašymas - ir rinka, valiuta, domenas (kita - kaip 20261201090000_payments.sql)
create or replace function public.vd_record_order(o jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  inserted boolean := false;
  it jsonb;
  pid text;
begin
  insert into public.orders (ref, stripe_session, payment_intent, user_id, email, name, phone, items, product_ids,
                             amount_total, amount_shipping, shipping, gift, credit_code, lang, amount_tax, tax_id,
                             market, currency, domain)
  values (o ->> 'ref', o ->> 'stripe_session', o ->> 'payment_intent', nullif(o ->> 'user_id', '')::uuid,
          coalesce(o ->> 'email', ''), coalesce(o ->> 'name', ''), coalesce(o ->> 'phone', ''),
          coalesce(o -> 'items', '[]'), coalesce(array(select jsonb_array_elements_text(o -> 'product_ids')), '{}'),
          coalesce((o ->> 'amount_total')::int, 0), coalesce((o ->> 'amount_shipping')::int, 0),
          coalesce(o -> 'shipping', '{}'), o -> 'gift', o ->> 'credit_code',
          case when o ->> 'lang' = 'en' then 'en' else 'lt' end,
          coalesce((o ->> 'amount_tax')::int, 0), nullif(o ->> 'tax_id', ''),
          coalesce(nullif(o ->> 'market', ''), 'eu'), upper(coalesce(nullif(o ->> 'currency', ''), 'EUR')), nullif(o ->> 'domain', ''))
  on conflict (stripe_session) do nothing;
  get diagnostics inserted = row_count;
  if inserted then
    for it in select * from jsonb_array_elements(coalesce(o -> 'items', '[]')) loop
      if it ? 'picks' then
        for pid in select jsonb_array_elements_text(it -> 'picks') loop
          update public.products set stock = greatest(stock - (it ->> 'qty')::int, 0) where id = pid and stock is not null;
        end loop;
      elsif coalesce((it ->> 'ml')::int, 0) > 2 then
        update public.products set stock = greatest(stock - (it ->> 'qty')::int, 0) where id = it ->> 'id' and stock is not null;
      end if;
    end loop;
    update public.orders set stock_applied = true where stripe_session = o ->> 'stripe_session';
  end if;
  return inserted;
end $$;
revoke all on function public.vd_record_order(jsonb) from public, anon, authenticated;
grant execute on function public.vd_record_order(jsonb) to service_role;

-- ── Pradinės rinkos: dabartiniai nustatymai → EU (pagrindinė), kopija → LT ir UK ─────────
-- Kopijuojami tik rinkos raktai (MK_CONTENT_KEYS) ir jų vertimai; settings.data lieka nepakeistas (bendri nustatymai).
do $$
declare
  s jsonb := coalesce((select data from public.settings where id = 1), '{}'::jsonb);
  keys text[] := array['hero','slides','slideSeconds','topbar','rails','tiles','story','tagline','zones','freeShippingFrom',
                       'dispatch','returnDays','payments','gift','company'];
  base jsonb;
  tr jsonb;
  uk jsonb;
  k text;
  all_cc text[];
begin
  if exists (select 1 from public.markets) then return; end if;
  base := (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(s) where key = any(keys));
  tr := (select coalesce(jsonb_object_agg(l.key, (select coalesce(jsonb_object_agg(x.key, x.value), '{}'::jsonb)
                                                   from jsonb_each(l.value) x where x.key = any(keys))), '{}'::jsonb)
         from jsonb_each(coalesce(s -> 'i18n', '{}'::jsonb)) l where jsonb_typeof(l.value) = 'object');
  base := base || jsonb_build_object('i18n', tr);
  all_cc := coalesce(array(select jsonb_array_elements_text(s -> 'countries')), array['LT']);

  -- JK: tik GB zona, kainos svarais (×0,86, suapvalinta iki x,49 / x,99), nemokamas pristatymas nuo 129 £
  uk := base || jsonb_build_object(
    'zones', coalesce((
      select jsonb_agg(z || jsonb_build_object(
        'freeFrom', 129,
        'methods', (select coalesce(jsonb_agg(m || jsonb_build_object('price', public.vd_mk_round((m ->> 'price')::numeric * 0.86, '49'))), '[]'::jsonb)
                    from jsonb_array_elements(z -> 'methods') m)))
      from jsonb_array_elements(coalesce(s -> 'zones', '[]'::jsonb)) z
      where (z -> 'countries') ? 'GB'), '[]'::jsonb),
    'freeShippingFrom', 129,
    'gift', coalesce(s -> 'gift', '{}'::jsonb) || jsonb_build_object('price', public.vd_mk_round(coalesce((s #>> '{gift,price}')::numeric, 2.5) * 0.86, '49'))
  );

  insert into public.markets (code, name, domain, active, sort, default_locale, locales, currency, countries, region, vat_rate, pricing, content, published_at)
  values
    ('lt', 'Lietuva', 'vaidore.lt', false, 1, 'lt', '{lt,en}', 'EUR', '{LT}', 'LT', 21, '{"rate":1,"round":"none"}', base, now()),
    ('eu', 'Europe', 'vaidore.com', true, 2, 'en', '{en,lt}', 'EUR', all_cc, '', 21, '{"rate":1,"round":"none"}', base, now()),
    ('uk', 'United Kingdom', 'vaidore.co.uk', false, 3, 'en', '{en,lt}', 'GBP', '{GB}', 'GB', 20, '{"rate":0.86,"round":"49"}', uk, now());
end $$;

-- Omnibus: pradinės kainos (istorija prasideda dabar)
select public.vd_log_prices();
