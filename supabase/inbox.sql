begin;

create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  source_url text check (source_url ~ '^https?://' and length(source_url) <= 2500),
  note text check (length(note) <= 12000),
  processed_at timestamptz,
  processing_note text check (length(processing_note) <= 4000),
  created_at timestamptz not null default now(),
  unique (owner_id,id)
);

create table public.inbox_images (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  item_id uuid not null,
  path text not null unique,
  check (split_part(path,'/',1)=owner_id::text and split_part(path,'/',2)='inbox'),
  foreign key (owner_id,item_id) references public.inbox_items(owner_id,id) on delete cascade
);

create index inbox_items_status_idx on public.inbox_items(owner_id,processed_at,created_at desc);
create index inbox_images_item_idx on public.inbox_images(owner_id,item_id);

do $$
declare
  t text;
  rule text := 'owner_id = (select auth.uid()) and exists (select 1 from public.allowed_users where user_id = (select auth.uid()))';
begin
  foreach t in array array['inbox_items','inbox_images'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('create policy inbox_read_own on public.%I for select to authenticated using (%s)',t,rule);
    execute format('create policy inbox_add_own on public.%I for insert to authenticated with check (%s)',t,rule);
    execute format('create policy inbox_change_own on public.%I for update to authenticated using (%s) with check (%s)',t,rule,rule);
    execute format('create policy inbox_remove_own on public.%I for delete to authenticated using (%s)',t,rule);
  end loop;
end $$;

commit;
