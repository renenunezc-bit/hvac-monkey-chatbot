-- TurfIQ cloud database. Every table is locked by default; the policies below open only what each role needs.
create schema if not exists private;
grant usage on schema private to authenticated;

create table public.orgs (id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 1 and 120), created_by uuid not null references auth.users, created_at timestamptz not null default now());
create table public.members (org_id uuid not null references public.orgs on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null check (role in ('owner','manager','crew','viewer')), name text, created_at timestamptz not null default now(), primary key (org_id, user_id));
create index on public.members (user_id);
create table public.invites (code text primary key, org_id uuid not null references public.orgs on delete cascade, role text not null check (role in ('owner','manager','crew','viewer')), created_by uuid not null, expires_at timestamptz not null default now() + interval '7 days', used_by uuid);
create sequence public.records_seq;
create table public.records (org_id uuid not null references public.orgs on delete cascade, id text not null, kind text not null check (kind in ('field','irrigation','moisture','observation','fert','assessment','expense','task','absence','product','org','photo','chat')), field_id text, data jsonb not null check (pg_column_size(data) < 1000000), deleted boolean not null default false, seq bigint not null default 0, updated_by uuid, updated_at timestamptz not null default now(), primary key (org_id, id));
create index on public.records (org_id, seq);
create table public.push_subscriptions (endpoint text primary key, org_id uuid not null references public.orgs on delete cascade, user_id uuid not null references auth.users on delete cascade, subscription jsonb not null, briefing text not null default '05:00', tz text not null default 'America/Los_Angeles', lang text not null default 'en', units text not null default 'us', muted text[] not null default '{}', last_sent date, seen text[] not null default '{}');
create table public.ai_usage (user_id uuid not null references auth.users on delete cascade, day date not null default current_date, n int not null default 0, primary key (user_id, day));

-- Role lookup used by every policy. Runs as owner so it does not trip over the members table's own rules.
create function private.role_in(org uuid) returns text language sql stable security definer set search_path = '' as $$ select role from public.members where org_id = org and user_id = (select auth.uid()) $$;
create function private.can_write(org uuid, k text) returns boolean language sql stable security definer set search_path = '' as $$
  select case private.role_in(org) when 'owner' then true when 'manager' then true when 'crew' then k in ('irrigation','moisture','observation','fert','assessment','expense','task','photo') else false end $$;

-- Sync order. The lock makes numbers appear in the order they commit, so no device skips a change.
create function private.stamp_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform pg_advisory_xact_lock(hashtextextended(new.org_id::text, 0)); new.seq := nextval('public.records_seq'); new.updated_by := auth.uid(); new.updated_at := now(); return new; end $$;
create trigger stamp before insert or update on public.records for each row execute function private.stamp_record();

-- An organization always keeps at least one owner.
create function private.keep_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') and exists (select 1 from public.orgs where id = old.org_id) then
    perform pg_advisory_xact_lock(hashtextextended(old.org_id::text, 1));
    if not exists (select 1 from public.members where org_id = old.org_id and role = 'owner' and user_id <> old.user_id) then raise exception 'An organization needs at least one owner.'; end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger keep_owner before update or delete on public.members for each row execute function private.keep_owner();

create function public.create_org(org_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.orgs (name, created_by) values (trim(org_name), auth.uid()) returning id into o;
  insert into public.members (org_id, user_id, role, name) select o, id, 'owner', coalesce(raw_user_meta_data ->> 'name', '') from auth.users where id = auth.uid();
  return o;
end $$;
create function public.create_invite(org uuid, invite_role text) returns text language plpgsql security definer set search_path = '' as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
begin
  if private.role_in(org) is distinct from 'owner' then raise exception 'Only an owner can invite people.'; end if;
  insert into public.invites (code, org_id, role, created_by) values (c, org, invite_role, auth.uid()); return c;
end $$;
create function public.accept_invite(invite_code text) returns json language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  update public.invites set used_by = auth.uid() where code = upper(trim(invite_code)) and used_by is null and expires_at > now() returning * into i;
  if i.code is null then raise exception 'That code is wrong, used or expired.'; end if;
  insert into public.members (org_id, user_id, role, name) select i.org_id, id, i.role, coalesce(raw_user_meta_data ->> 'name', '') from auth.users where id = auth.uid() on conflict do nothing;
  return json_build_object('org_id', i.org_id, 'role', private.role_in(i.org_id));
end $$;
-- Daily cap on paid AI calls per person. Only the edge functions (service role) can call it.
create function public.count_ai(uid uuid, cap int) returns boolean language sql security definer set search_path = '' as $$
  insert into public.ai_usage as a (user_id, n) values (uid, 1) on conflict (user_id, day) do update set n = a.n + 1 returning n <= cap $$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.role_in(uuid), private.can_write(uuid, text) to authenticated;
grant execute on function public.create_org(text), public.create_invite(uuid, text), public.accept_invite(text) to authenticated;
revoke execute on function public.count_ai(uuid, int) from authenticated;
grant execute on function public.count_ai(uuid, int) to service_role;

alter table public.orgs enable row level security; alter table public.members enable row level security; alter table public.invites enable row level security;
alter table public.records enable row level security; alter table public.push_subscriptions enable row level security; alter table public.ai_usage enable row level security;
revoke all on public.orgs, public.members, public.invites, public.records, public.push_subscriptions, public.ai_usage from anon, authenticated;
grant select on public.orgs to authenticated;
grant select, delete on public.members to authenticated; grant update (role) on public.members to authenticated;
grant select, insert, update on public.records to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.orgs, public.members, public.invites, public.records, public.push_subscriptions, public.ai_usage to service_role;
grant usage on sequence public.records_seq to service_role;

create policy "members read their org" on public.orgs for select to authenticated using (private.role_in(id) is not null);
create policy "members see the team" on public.members for select to authenticated using (private.role_in(org_id) is not null);
create policy "owners change roles" on public.members for update to authenticated using (private.role_in(org_id) = 'owner') with check (private.role_in(org_id) = 'owner');
create policy "owners remove people" on public.members for delete to authenticated using (private.role_in(org_id) = 'owner');
create policy "members read records" on public.records for select to authenticated using (private.role_in(org_id) is not null);
create policy "add records by role" on public.records for insert to authenticated with check (private.can_write(org_id, kind));
create policy "change records by role" on public.records for update to authenticated using (private.can_write(org_id, kind)) with check (private.can_write(org_id, kind));
create policy "own push devices" on public.push_subscriptions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.role_in(org_id) is not null);

-- Private photo storage, one folder per organization.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;
create function private.photo_org(path text) returns uuid language sql immutable set search_path = '' as $$ select case when path ~ '^[0-9a-f-]{36}/' then split_part(path, '/', 1)::uuid end $$;
grant execute on function private.photo_org(text) to authenticated;
create policy "turfiq photos read" on storage.objects for select to authenticated using (bucket_id = 'photos' and private.role_in(private.photo_org(name)) is not null);
create policy "turfiq photos add" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and private.can_write(private.photo_org(name), 'photo'));
create policy "turfiq photos replace" on storage.objects for update to authenticated using (bucket_id = 'photos' and private.can_write(private.photo_org(name), 'photo')) with check (bucket_id = 'photos' and private.can_write(private.photo_org(name), 'photo'));
