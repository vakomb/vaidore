-- v48: prekių aprašymuose - be naudojimo nurodymų (juos rodo interaktyvi pamoka „Kaip naudoti“ prekės puslapyje).
-- Pašalinami šablonų sakiniai lietuviškame aprašyme ir angliškame vertime (i18n.en.description).
do $$
declare
  lt text[] := array[
    'Pirmą kartą uždekite bent valandai, kad vaškas tolygiai išsilydytų visu paviršiumi.',
    'Užtenka kelių lašų į difuzoriaus vandenį - kvapas tolygiai pasklinda po visą patalpą.',
    'Užtenka 1-2 purškimų į orą arba ant užuolaidų, patalynės ir minkštų baldų - kvapas ilgai išlieka ore ir audiniuose.',
    'Užtenka 1-2 purškimų į orą arba ant užuolaidų, patalynės ir minkštų baldų iš maždaug 30 cm atstumo - kvapas ilgai išlieka ore ir audiniuose.',
    'Įdėkite 1-2 kubelius į aromalempos dubenėlį ir uždekite arbatinę žvakutę - vaškas pamažu ištirpsta ir ilgai skleidžia kvapą.',
    'Apvertus lazdeles kas kelias dienas, kvapas sustiprėja.',
    'Įlašinkite kelis lašus aromatinio aliejaus į vandenį - ir namai prisipildys kvapo.',
    'Į dubenėlį įdėkite 1-2 vaško kubelius arba įpilkite vandens su keliais lašais aliejaus, apačioje uždekite arbatinę žvakutę - šiluma lėtai ištirpdo vašką ir kvapas tolygiai pasklinda po kambarį.',
    'Į viršutinį dubenėlį įdėkite 1-2 vaško kubelius arba įpilkite vandens su keliais lašais aliejaus, apačioje uždekite arbatinę žvakutę - šiluma lėtai ištirpdo vašką ir kvapas tolygiai pasklinda po kambarį.',
    'Pakabinkite ant galinio vaizdo veidrodėlio taip, kad buteliukas nesiliestų su stiklu ar plastiku.'
  ];
  en text[] := array[
    'On the first burn, let it burn for at least an hour so the wax melts evenly across the whole surface.',
    'A few drops in your diffuser''s water are enough - the scent spreads evenly through the whole room.',
    'One or two sprays into the air or onto curtains, bedding and upholstery are enough - the scent lingers in the air and on fabrics.',
    'One or two sprays are enough - into the air or onto curtains, bedding and upholstery from about 30 cm.',
    'Place 1-2 cubes in the bowl of a wax burner and light a tealight underneath - the wax slowly melts and releases its fragrance for a long time.',
    'Place one or two cubes in the bowl of a wax burner and light a tealight underneath - the wax slowly melts and releases its fragrance for a long time.',
    'Turn the reeds every few days to refresh the scent.',
    'Add a few drops of fragrance oil to the water and your home will fill with scent.',
    'Place 1-2 wax cubes in the bowl or add water with a few drops of oil, then light a tealight underneath - the gentle heat slowly melts the wax and the scent spreads evenly through the room.'
  ];
  x text;
begin
  foreach x in array lt loop
    update products
       set description = btrim(regexp_replace(replace(description, x, ''), '\s{2,}', ' ', 'g'))
     where type <> 'kvepalai' and description like '%' || x || '%';
  end loop;
  foreach x in array en loop
    update products
       set i18n = jsonb_set(i18n, '{en,description}', to_jsonb(btrim(regexp_replace(replace(i18n->'en'->>'description', x, ''), '\s{2,}', ' ', 'g'))))
     where type <> 'kvepalai' and i18n->'en'->>'description' like '%' || x || '%';
  end loop;
end $$;
