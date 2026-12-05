-- v71b: trigerio funkcija vd_log_prices_trg (Omnibus kainų istorija) - tik trigeriams, ne viešam /rest/v1/rpc
-- (Supabase saugumo patarimas „Public Can Execute SECURITY DEFINER Function“)
revoke all on function public.vd_log_prices_trg() from public, anon, authenticated;
