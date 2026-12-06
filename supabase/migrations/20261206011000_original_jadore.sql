-- v75b: J'adore originalo buteliukas pakeistas (nauja nuotrauka - naujas failo vardas, kad nebūtų senos kopijos)
update scents set inspired_image = 'img/originalai/jadore-2.webp' where id = 'jadore';
update products p set inspired_image = s.inspired_image from scents s where p.scent_id = s.id and s.id = 'jadore';
