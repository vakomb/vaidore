-- v76: kvapų gidas (44-guide.js) - kvapo pobūdis filtrų kapsulėms:
--   fresh - „Gaivūs ir vaisiniai“, woody - „Sumedėję ir aštrūs“, sweet - „Saldūs ir ambriniai“ (galima keli).
-- Keičiama administravime: Katalogas → Kvapai → kvapas → „Kvapų gidas“. Tuščias - parduotuvė parenka pagal kvapo šeimą.
-- Lytis (gender) ir šeima (family) kvapų lentelėje jau yra. Skaito visi (esama scents SELECT politika), keičia administratorius.
alter table public.scents add column if not exists accords text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'scents_accords_check') then
    alter table public.scents add constraint scents_accords_check check (accords <@ array['fresh', 'woody', 'sweet']::text[]);
  end if;
end $$;

-- Pradinės reikšmės pagal originalų kvapų piramides (keičiama administravime)
update public.scents s
set accords = v.acc
from (
  values
    ('amodore', array['fresh', 'sweet']),
    ('angedore', array['sweet']),
    ('baccadore', array['woody', 'sweet']),
    ('belladore', array['sweet']),
    ('chadore', array['woody']),
    ('cledore', array['fresh']),
    ('codore', array['fresh', 'woody']),
    ('creedore', array['fresh', 'woody']),
    ('crydore', array['fresh']),
    ('deladore', array['fresh']),
    ('eufodore', array['sweet']),
    ('gabidore', array['fresh']),
    ('goodore', array['sweet']),
    ('invidore', array['fresh', 'woody']),
    ('jadore', array['fresh']),
    ('libradore', array['sweet']),
    ('madore', array['sweet']),
    ('mavidore', array['fresh']),
    ('millidore', array['woody', 'sweet']),
    ('nifodore', array['sweet']),
    ('opiudore', array['sweet']),
    ('sauvadore', array['fresh', 'woody']),
    ('scentdore', array['woody', 'sweet']),
    ('sired', array['fresh', 'sweet']),
    ('tobadore', array['woody', 'sweet']),
    ('vanidore', array['sweet']),
    ('waydore', array['fresh'])
) as v(id, acc)
where s.id = v.id and s.accords = '{}';
