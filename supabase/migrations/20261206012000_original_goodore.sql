-- v75c: Good Girl originalo buteliukas - sava panaši nuotrauka permatomame fone
update scents set inspired_image = 'img/originalai/goodore.webp' where id = 'goodore';
update products p set inspired_image = s.inspired_image from scents s where p.scent_id = s.id and s.id = 'goodore';
