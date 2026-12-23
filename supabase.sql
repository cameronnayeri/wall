-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.items (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null default '{}',
  deleted boolean not null default false,
  edited_at bigint not null,
  changed_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists items_changed on public.items (user_id, changed_at);

-- The newest edit wins, even if an offline device sends an old one late.
create or replace function public.items_newest() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.edited_at < old.edited_at then return null; end if;
  new.changed_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists items_newest on public.items;
create trigger items_newest before insert or update on public.items
  for each row execute function public.items_newest();

-- Only your own login can see or change your things.
alter table public.items enable row level security;
drop policy if exists own_items on public.items;
create policy own_items on public.items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.items to authenticated;

insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
drop policy if exists own_photos on storage.objects;
create policy own_photos on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- One small write a day, so Supabase never sees the project as inactive.
-- Anyone with the public key can call it, but all it can do is move this one clock.
create table if not exists public.heartbeat (id int primary key check (id = 1), beat timestamptz not null, beats bigint not null);
insert into public.heartbeat values (1, now() - interval '1 day', 0) on conflict (id) do nothing;
alter table public.heartbeat enable row level security;
create or replace function public.keep_awake() returns timestamptz
language sql security definer set search_path = '' as $$
  update public.heartbeat set beat = now(), beats = beats + 1 where id = 1 returning beat;
$$;
revoke all on function public.keep_awake() from public;
grant execute on function public.keep_awake() to anon, authenticated;
