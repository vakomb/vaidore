-- v62: administravimo nustatymai paskyroje (masinio redagavimo pasirinkti laukai ir pan.)
-- Saugoma prie paties administratoriaus profilio, todėl pasirinkimas lieka ir kitą dieną, ir kitame įrenginyje.
-- Keisti gali tik pats savininkas (esama politika „profiles: savo keičia“), skaityti - jis ir administratorius.
alter table public.profiles add column if not exists admin_prefs jsonb not null default '{}'::jsonb;

comment on column public.profiles.admin_prefs is 'Administravimo skydelio nustatymai (pvz. { "bulk": { "fields": [...], "at": ms } })';
