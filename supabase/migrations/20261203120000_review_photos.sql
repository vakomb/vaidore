-- v58: atsiliepimai su nuotraukomis (iki 5). Nuotraukas tikrina ir įkelia tik serveris (Edge Function shop/review,
-- service role) į viešą Storage aplanką „reviews“; tiesiogiai įkelti ar trinti niekas negali (politikų nėra).
-- Administratorius nuotraukas šalina per shop/admin (review-photo-delete / review-delete).

alter table public.reviews add column if not exists photos text[] not null default '{}';
alter table public.reviews drop constraint if exists reviews_photos_max;
alter table public.reviews add constraint reviews_photos_max check (coalesce(array_length(photos, 1), 0) <= 5);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];
