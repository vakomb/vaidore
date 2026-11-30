-- v39: Stripe mokėjimai iki galo - PVM suma, įmonės PVM kodas, grąžinta suma (ir dalinai), ginčai (chargeback).
-- Įrašo tik serveris (Edge Function „shop“, service_role): vd_record_order ir webhook „charge.refunded“ / „charge.dispute.created“.
-- RLS: stulpelių pridėjimas politikų nekeičia (pirkėjas mato savo užsakymą, administratorius - visus).
alter table public.orders add column if not exists amount_tax int not null default 0;        -- PVM centais (Stripe Tax)
alter table public.orders add column if not exists amount_refunded int not null default 0;   -- grąžinta centais
alter table public.orders add column if not exists refunded_at timestamptz;
alter table public.orders add column if not exists tax_id text;                              -- įmonės PVM kodas (pirkėjo įvestas)
alter table public.orders add column if not exists dispute jsonb;                            -- { id, reason, amount, status, due_by }

-- Užsakymo įrašymas (vieną kartą) + likučiai - ir PVM suma bei įmonės PVM kodas
create or replace function public.vd_record_order(o jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  inserted boolean := false;
  it jsonb;
  pid text;
begin
  insert into public.orders (ref, stripe_session, payment_intent, user_id, email, name, phone, items, product_ids,
                             amount_total, amount_shipping, shipping, gift, credit_code, lang, amount_tax, tax_id)
  values (o ->> 'ref', o ->> 'stripe_session', o ->> 'payment_intent', nullif(o ->> 'user_id', '')::uuid,
          coalesce(o ->> 'email', ''), coalesce(o ->> 'name', ''), coalesce(o ->> 'phone', ''),
          coalesce(o -> 'items', '[]'), coalesce(array(select jsonb_array_elements_text(o -> 'product_ids')), '{}'),
          coalesce((o ->> 'amount_total')::int, 0), coalesce((o ->> 'amount_shipping')::int, 0),
          coalesce(o -> 'shipping', '{}'), o -> 'gift', o ->> 'credit_code',
          case when o ->> 'lang' = 'en' then 'en' else 'lt' end,
          coalesce((o ->> 'amount_tax')::int, 0), nullif(o ->> 'tax_id', ''))
  on conflict (stripe_session) do nothing;
  get diagnostics inserted = row_count;
  if inserted then
    for it in select * from jsonb_array_elements(coalesce(o -> 'items', '[]')) loop
      if it ? 'picks' then
        for pid in select jsonb_array_elements_text(it -> 'picks') loop
          update public.products set stock = greatest(stock - (it ->> 'qty')::int, 0) where id = pid and stock is not null;
        end loop;
      elsif coalesce((it ->> 'ml')::int, 0) > 2 then
        -- mėginukai (2 ml) išpilstomi iš atskiros talpos - buteliukų likutis mažinamas tik perkant buteliuką
        update public.products set stock = greatest(stock - (it ->> 'qty')::int, 0) where id = it ->> 'id' and stock is not null;
      end if;
    end loop;
    update public.orders set stock_applied = true where stripe_session = o ->> 'stripe_session';
  end if;
  return inserted;
end $$;
revoke all on function public.vd_record_order(jsonb) from public, anon, authenticated;
grant execute on function public.vd_record_order(jsonb) to service_role;

-- Grąžinimui pagal mokėjimą (webhook „charge.refunded“ ieško užsakymo pagal payment_intent)
create index if not exists orders_payment_intent_idx on public.orders (payment_intent);
