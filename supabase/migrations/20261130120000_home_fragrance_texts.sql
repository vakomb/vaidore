-- v36: parduotuvė paleidžiama be kvepalų (kvepalai paslėpti administravime) - šūkis ir „Mūsų istorija“ be kvepalų ir
-- mėginukų, apie prabangių kvepalų įkvėptus namų kvapus (LT ir EN). Kvepalus vėl įjungus - tekstus galima keisti
-- administravime (Nustatymai, Vitrina → „Mūsų istorija“, Nustatymai → „Anglų kalba (EN)“).
update public.settings
set data = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        data,
        '{tagline}',
        to_jsonb('Prabangių kvepalų įkvėpti namų kvapai: žvakės, difuzoriai, aliejai ir purškikliai. Mėgstamas kvapas - visuose namuose.'::text)
      ),
      '{story,text}',
      to_jsonb('Vaidore gimė iš paprastos minties: mėgstamas kvapas turi lydėti ne tik jus, bet ir jūsų namus. Kiekvienas mūsų kvapas įkvėptas žinomo kvepalo, o natas aprašome taip, kad suprastumėte be parfumerio žodyno.'::text)
    ),
    '{i18n,en,tagline}',
    to_jsonb('Home fragrance inspired by luxury perfumes: candles, diffusers, oils and room sprays. Your favourite scent throughout your home.'::text)
  ),
  '{i18n,en,story,text}',
  to_jsonb('Vaidore was born from a simple idea: your favourite scent should stay with you not only on your skin, but in your home too. Every scent we make is inspired by a well-known perfume, and we describe the notes so that you don''t need a perfumer''s vocabulary to understand them.'::text)
)
where id = 1
  and data->>'tagline' like '%mėginuk%';
