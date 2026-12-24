begin;
set local search_path = public, extensions, pg_catalog;
create extension if not exists pg_trgm;
create table public.allowed_users(user_id uuid primary key references auth.users on delete cascade);
alter table public.allowed_users enable row level security;
revoke all on public.allowed_users from public, anon, authenticated;
grant select on public.allowed_users to authenticated;
create policy own_access on public.allowed_users for select to authenticated using (user_id = (select auth.uid()));

create table public.place_types(id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade, name text not null check (btrim(name) <> ''), unique(owner_id,name),unique(owner_id,id));
create table public.categories(like public.place_types including all);
alter table public.categories add foreign key(owner_id) references auth.users on delete cascade;
create table public.tags(like public.place_types including all);
alter table public.tags add foreign key(owner_id) references auth.users on delete cascade;
create table public.collections(like public.place_types including all);
alter table public.collections add foreign key(owner_id) references auth.users on delete cascade;

create table public.places(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check (btrim(name) <> ''), branch_name text,
 type_id uuid, category_id uuid,
 province text, city text, district text, address text, phone text,
 latitude double precision check(latitude between -90 and 90), longitude double precision check(longitude between -180 and 180),
 opening_hours text, closed_days text, parking boolean, reservation text, price_range text,
 naver_map_url text, kakao_map_url text, google_map_url text, instagram_url text, website_url text, blog_url text, reference_url text,
 ai_summary text, atmosphere text, spatial_features text, architectural_features text, interior_style text,
 recommended_occasions text, verification_status text check(verification_status in ('verified','review')), last_verified_at date, import_method text,
 personal_note text, personal_rating numeric check(personal_rating between 0 and 5 and mod(personal_rating,0.5)=0),
 visit_status text not null default 'wanted' check(visit_status in ('wanted','visited')),
 is_favorite boolean not null default false, revisit_intention boolean, visit_date date, recommended_by text, discovery_channel text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 unique(owner_id,id),
 foreign key(owner_id,type_id) references public.place_types(owner_id,id) on delete set null(type_id),
 foreign key(owner_id,category_id) references public.categories(owner_id,id) on delete set null(category_id)
);
create table public.visits(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 place_id uuid not null, visited_on date not null, ordered_menu text, amount integer check(amount>=0), companions text,
 rating numeric check(rating between 0 and 5 and mod(rating,0.5)=0), review text,
 created_at timestamptz not null default now(), unique(owner_id,place_id,id),
 foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade
);
create table public.photos(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 place_id uuid not null, visit_id uuid, path text not null unique, thumbnail_path text, source_url text, is_cover boolean not null default false,
 check(split_part(path,'/',1)=owner_id::text and (thumbnail_path is null or split_part(thumbnail_path,'/',1)=owner_id::text)),
 foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade,
 foreign key(owner_id,place_id,visit_id) references public.visits(owner_id,place_id,id) on delete cascade
);
create unique index photos_cover_idx on public.photos(place_id) where is_cover;
create table public.place_sources(
 owner_id uuid not null default auth.uid() references auth.users on delete cascade, place_id uuid not null,
 url text not null, source_type text, source_account text, source_post_date date,
 primary key(place_id,url), foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade
);
create table public.place_menus(
 owner_id uuid not null default auth.uid() references auth.users on delete cascade, place_id uuid not null, name text not null,
 primary key(place_id,name), foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade
);
create table public.place_tags(
 owner_id uuid not null default auth.uid() references auth.users on delete cascade, place_id uuid not null, tag_id uuid not null,
 is_recommended boolean not null default false, primary key(place_id,tag_id),
 foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade,
 foreign key(owner_id,tag_id) references public.tags(owner_id,id) on delete cascade
);
create table public.collection_places(
 owner_id uuid not null default auth.uid() references auth.users on delete cascade, place_id uuid not null, collection_id uuid not null,
 primary key(place_id,collection_id), foreign key(owner_id,place_id) references public.places(owner_id,id) on delete cascade,
 foreign key(owner_id,collection_id) references public.collections(owner_id,id) on delete cascade
);

create index places_name_idx on public.places using gin(name gin_trgm_ops);
create index places_address_idx on public.places using gin(address gin_trgm_ops);
create index places_recent_idx on public.places(owner_id,created_at desc);
create index visits_date_idx on public.visits(owner_id,place_id,visited_on desc);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger places_touch before update on public.places for each row execute function public.touch_updated_at();

do $$
declare t text; rule text := 'owner_id = (select auth.uid()) and exists (select 1 from public.allowed_users where user_id = (select auth.uid()))';
begin
 foreach t in array array['places','place_types','categories','tags','collections','visits','photos','place_sources','place_menus','place_tags','collection_places'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('create policy read_own on public.%I for select to authenticated using (%s)', t,rule);
  execute format('create policy add_own on public.%I for insert to authenticated with check (%s)', t,rule);
  execute format('create policy change_own on public.%I for update to authenticated using (%s) with check (%s)', t,rule,rule);
  execute format('create policy remove_own on public.%I for delete to authenticated using (%s)', t,rule);
 end loop;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('place-photos','place-photos',false,8388608,array['image/jpeg','image/png','image/webp']);
do $$
declare rule text := 'bucket_id = ''place-photos'' and (storage.foldername(name))[1] = (select auth.uid())::text and exists (select 1 from public.allowed_users where user_id = (select auth.uid()))';
begin
 execute format('create policy neu_read on storage.objects for select to authenticated using (%s)',rule);
 execute format('create policy neu_add on storage.objects for insert to authenticated with check (%s)',rule);
 execute format('create policy neu_change on storage.objects for update to authenticated using (%s) with check (%s)',rule,rule);
 execute format('create policy neu_remove on storage.objects for delete to authenticated using (%s)',rule);
end $$;
commit;
