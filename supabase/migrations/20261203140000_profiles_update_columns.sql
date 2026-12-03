-- v62b: saugumas - pirkėjas savo profilyje keičia tik savo duomenis.
-- „revoke update (stripe_customer, email)“ (20261115000000_shop.sql) neveikė: stulpelio teisės atėmimas nieko nekeičia,
-- kol lieka visos lentelės UPDATE teisė (Supabase ją suteikia numatytai). Todėl atimama visa UPDATE teisė ir
-- grąžinama tik stulpeliams, kuriuos keičia parduotuvė ir administravimas. stripe_customer ir email keičia tik serveris.
revoke update on public.profiles from anon, authenticated;
grant update (name, phone, address, locker, favorites, admin_prefs) on public.profiles to authenticated;
