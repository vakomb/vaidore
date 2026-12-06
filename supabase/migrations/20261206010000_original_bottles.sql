-- v75: originalų buteliukai - savos, teisiškai saugios panašios nuotraukos permatomame fone (img/originalai/<kvapas>.webp, 800 x 800)
with v(id) as (values
  ('amodore'),  ('angedore'),  ('baccadore'),  ('belladore'),  ('chadore'),  ('cledore'),  ('codore'),  ('creedore'),  ('crydore'),  ('deladore'),  ('eufodore'),  ('gabidore'),  ('invidore'),  ('jadore'),  ('libradore'),  ('madore'),  ('mavidore'),  ('millidore'),  ('nifodore'),  ('opiudore'),  ('sauvadore'),  ('scentdore'),  ('sired'),  ('tobadore'),  ('vanidore'),  ('waydore')
)
update scents s set inspired_image = 'img/originalai/' || s.id || '.webp' from v where v.id = s.id;

update products p set inspired_image = s.inspired_image from scents s where p.scent_id = s.id and s.inspired_image like 'img/originalai/%';
