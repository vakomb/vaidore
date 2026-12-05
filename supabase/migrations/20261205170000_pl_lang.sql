-- v73: lenkų kalba (pl) - užsakymai, naujienlaiškis, „Pranešti, kai bus“, atsiliepimai gali būti lenkiški
-- (anksčiau leista tik lt / en). RLS politikos nekeičiamos - keičiami tik stulpelio „lang“ apribojimai.
alter table public.orders drop constraint orders_lang_chk;
alter table public.orders add constraint orders_lang_chk check (lang in ('lt', 'en', 'pl'));
alter table public.newsletter drop constraint newsletter_lang_chk;
alter table public.newsletter add constraint newsletter_lang_chk check (lang in ('lt', 'en', 'pl'));
alter table public.restock_requests drop constraint restock_lang_chk;
alter table public.restock_requests add constraint restock_lang_chk check (lang in ('lt', 'en', 'pl'));
alter table public.reviews drop constraint reviews_lang_check;
alter table public.reviews add constraint reviews_lang_check check (lang in ('lt', 'en', 'pl'));

-- Užsakymo įrašymas - kalba lt / en / pl (kita - kaip 20261205120000_markets.sql)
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
          case when o ->> 'lang' in ('en', 'pl') then o ->> 'lang' else 'lt' end,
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
