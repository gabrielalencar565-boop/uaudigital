-- Seletor de fotos: a equipe monta uma galeria (cliente avulso, só o nome), o cliente abre pelo link e escolhe.
-- O cliente nunca vê o original: só a cópia reduzida com marca d'água, guardada no bucket privado.
create table public.photo_galleries (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null default public.current_agency_id() references public.agencies(id) on delete cascade,
  client_name text not null,
  title text not null default '',
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  drive_folder_id text,
  package_limit integer check (package_limit > 0),
  client_note text,
  submitted_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.photo_gallery_photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.photo_galleries(id) on delete cascade,
  file_name text not null,
  drive_file_id text,
  preview_path text not null,
  thumb_path text not null,
  selected boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (gallery_id, file_name)
);

create index photo_galleries_agency_idx on public.photo_galleries (agency_id, created_at desc);
create index photo_gallery_photos_gallery_idx on public.photo_gallery_photos (gallery_id, position);

alter table public.photo_galleries enable row level security;
alter table public.photo_gallery_photos enable row level security;

create policy "photo_galleries_team" on public.photo_galleries for all to authenticated
  using (agency_id = (select public.current_agency_id()))
  with check (agency_id = (select public.current_agency_id()));

create policy "photo_gallery_photos_team" on public.photo_gallery_photos for all to authenticated
  using (exists (select 1 from public.photo_galleries g where g.id = gallery_id and g.agency_id = (select public.current_agency_id())))
  with check (exists (select 1 from public.photo_galleries g where g.id = gallery_id and g.agency_id = (select public.current_agency_id())));

-- Cópias com marca d'água, numa pasta por agência (<agency_id>/<galeria>/<arquivo>.jpg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-galleries', 'photo-galleries', false, 3145728, array['image/jpeg'])
on conflict (id) do nothing;

create policy "photo_galleries_read" on storage.objects for select to authenticated
  using (bucket_id = 'photo-galleries' and (storage.foldername(name))[1] = (select public.current_agency_id())::text);
create policy "photo_galleries_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'photo-galleries' and (storage.foldername(name))[1] = (select public.current_agency_id())::text);
create policy "photo_galleries_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photo-galleries' and (storage.foldername(name))[1] = (select public.current_agency_id())::text);

-- Aviso no celular de quem criou a galeria quando o cliente envia a seleção
create or replace function public.photo_galleries_push_on_submit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if old.submitted_at is null and new.submitted_at is not null then
    select count(*) into v_total from public.photo_gallery_photos p where p.gallery_id = new.id and p.selected;
    perform public.internal_push(new.created_by, 'Fotos escolhidas', new.client_name || ' escolheu ' || v_total || ' fotos.');
  end if;
  return new;
end;
$$;

revoke execute on function public.photo_galleries_push_on_submit() from public, anon, authenticated;

create trigger photo_galleries_push_on_submit after update of submitted_at on public.photo_galleries
  for each row execute function public.photo_galleries_push_on_submit();
