-- My Khata Phase 3A: private per-user cloud backup container.
-- Run this in Supabase Dashboard > SQL Editor > New query.
-- RLS is enabled explicitly; never disable it for this table.
create table if not exists public.khata_cloud_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  schema_version integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.khata_cloud_backups enable row level security;

 drop policy if exists "Users can read their own Khata backup" on public.khata_cloud_backups;
create policy "Users can read their own Khata backup"
  on public.khata_cloud_backups for select
  to authenticated using (auth.uid() = user_id);

 drop policy if exists "Users can create their own Khata backup" on public.khata_cloud_backups;
create policy "Users can create their own Khata backup"
  on public.khata_cloud_backups for insert
  to authenticated with check (auth.uid() = user_id);

 drop policy if exists "Users can update their own Khata backup" on public.khata_cloud_backups;
create policy "Users can update their own Khata backup"
  on public.khata_cloud_backups for update
  to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.khata_cloud_backups from anon;
grant select, insert, update on public.khata_cloud_backups to authenticated;
