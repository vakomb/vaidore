-- v73: kainų istorija (Omnibus, price_low30) - su valiuta. Mažiausia 30 d. kaina skaičiuojama tik iš įrašų ta pačia
-- valiuta, kokia rinka prekiauja dabar. Rinka „pl“ buvo sukurta administravime su EUR kainomis (2026-12-05 16:14),
-- migracija 20261205171000 ją perjungė į PLN - seni įrašai eurais (8,90-43,99) nebebus rodomi kaip „mažiausia kaina“ zlotais.
-- Niekas netrinama: seni įrašai lieka su currency = 'EUR'. Pakeitus rinkos valiutą ateityje - tas pats veikia savaime.

alter table public.price_history add column if not exists currency text;

-- Lenkijos rinkos įrašai iki perjungimo į PLN - eurais
update public.price_history h
set currency = 'EUR'
where h.market = 'pl' and h.currency is null and h.at < timestamptz '2026-12-05 19:59:00+00';

-- Kiti įrašai - dabartinė rinkos valiuta
update public.price_history h
set currency = m.currency
from public.markets m
where m.code = h.market and h.currency is null;

-- Įrašo dabartines kainas (tik pasikeitusias - kaina ar valiuta) - visoms rinkoms ar vienai, visoms prekėms ar vienai
create or replace function public.vd_log_prices(p_market text default null, p_product text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.price_history (market, product_id, ml, price, currency)
  select e.market, e.product_id, e.ml, e.price, e.currency
  from (
    select m.code as market, m.currency, p.id as product_id, (s ->> 'ml')::numeric as ml,
           public.vd_mk_price((s ->> 'price')::numeric, m.pricing,
             nullif(mp.prices -> ((s ->> 'ml')::numeric::text) ->> 'price', '')::numeric) as price
    from public.markets m
    cross join public.products p
    cross join lateral jsonb_array_elements(coalesce(p.sizes, '[]'::jsonb)) s
    left join public.market_products mp on mp.market = m.code and mp.product_id = p.id
    where (p_market is null or m.code = p_market) and (p_product is null or p.id = p_product)
      and coalesce((s ->> 'price')::numeric, 0) > 0
  ) e
  where e.price > 0 and (e.price, e.currency) is distinct from (
    select h.price, h.currency from public.price_history h
    where h.market = e.market and h.product_id = e.product_id and h.ml = e.ml
    order by h.at desc, h.id desc limit 1
  );
end $$;
revoke all on function public.vd_log_prices(text, text) from public, anon, authenticated;

-- Rinkos valiutos pakeitimas - taip pat naujas kainų įrašas
create or replace function public.vd_log_prices_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'products' then
    if tg_op = 'INSERT' or new.sizes is distinct from old.sizes then perform public.vd_log_prices(null, new.id); end if;
  elsif tg_table_name = 'market_products' then
    perform public.vd_log_prices(new.market, new.product_id);
  elsif tg_table_name = 'markets' then
    if tg_op = 'INSERT' or new.pricing is distinct from old.pricing or new.currency is distinct from old.currency then
      perform public.vd_log_prices(new.code, null);
    end if;
  end if;
  return null;
end $$;
revoke all on function public.vd_log_prices_trg() from public, anon, authenticated;
create or replace trigger markets_price_log after insert or update of pricing, currency on public.markets
  for each row execute function public.vd_log_prices_trg();

-- Mažiausia kaina per paskutines 30 d. (įskaitant kainą, galiojusią 30 d. laikotarpio pradžioje) - tik rinkos valiuta
create or replace view public.price_low30 with (security_invoker = true) as
select market, product_id, ml, min(price) as low
from (
  select h.market, h.product_id, h.ml, h.price
  from public.price_history h
  join public.markets m on m.code = h.market
  where h.at >= now() - interval '30 days' and coalesce(h.currency, m.currency) = m.currency
  union all
  (select distinct on (h.market, h.product_id, h.ml) h.market, h.product_id, h.ml, h.price
   from public.price_history h
   join public.markets m on m.code = h.market
   where h.at < now() - interval '30 days' and coalesce(h.currency, m.currency) = m.currency
   order by h.market, h.product_id, h.ml, h.at desc, h.id desc)
) x
group by market, product_id, ml;
grant select on public.price_low30 to anon, authenticated;
