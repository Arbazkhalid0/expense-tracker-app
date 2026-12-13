-- My Khata Phase 3B.1 — safer profiles + avatar storage.
-- Run once in Supabase SQL Editor. Safe to re-run.
-- This migration does NOT modify or migrate any financial/Khata records.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(full_name) <= 80)
);

-- Email identity is case-insensitive; Supabase Auth remains the source of identity.
create unique index if not exists profiles_email_lower_unique on public.profiles (lower(email));
create index if not exists profiles_updated_at_idx on public.profiles (updated_at desc);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are viewable by their owner" on public.profiles;
create policy "Profiles are viewable by their owner"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id and lower(email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id and lower(email) = lower(auth.jwt() ->> 'email'));

-- Create a profile automatically when a Supabase Auth identity is created.
create or replace function public.mykhata_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists mykhata_on_auth_user_created on auth.users;
create trigger mykhata_on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.mykhata_handle_new_auth_user();

-- Keep the profile email in step if the verified Auth email changes.
create or replace function public.mykhata_sync_auth_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
       set email = lower(coalesce(new.email, '')),
           updated_at = now()
     where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists mykhata_on_auth_email_updated on auth.users;
create trigger mykhata_on_auth_email_updated
  after update of email on auth.users
  for each row execute procedure public.mykhata_sync_auth_email();

-- Backfill existing Auth identities (including accounts created before this migration).
insert into public.profiles (id, email, full_name, avatar_url)
select u.id, lower(coalesce(u.email, '')),
       coalesce(u.raw_user_meta_data ->> 'full_name', ''),
       u.raw_user_meta_data ->> 'avatar_url'
  from auth.users u
 where u.email is not null
on conflict (id) do update
  set email = excluded.email,
      full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;

-- Public read is intentional for profile avatars; writes are restricted to the owner folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 3145728,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'profile-avatars');

drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ ('^' || auth.uid()::text || '/avatar\.(jpg|png|webp)$')
  );

drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar"
  on storage.objects for update to authenticated
  using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ ('^' || auth.uid()::text || '/avatar\.(jpg|png|webp)$')
  );

drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar"
  on storage.objects for delete to authenticated
  using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
