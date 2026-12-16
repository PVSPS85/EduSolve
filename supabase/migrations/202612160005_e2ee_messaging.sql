-- E2EE device public key registry, atomic one-time prekey claiming, and message encryption metadata.
-- Private keys NEVER leave client devices. Legacy messages retain encryption_version = NULL.

create table if not exists public.user_e2ee_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 128),
  registration_id integer not null,
  identity_public_key text not null,
  signed_prekey_id integer not null,
  signed_prekey_public text not null,
  signed_prekey_signature text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create table if not exists public.user_e2ee_prekeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_id text not null,
  key_id integer not null,
  public_key text not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, device_id, key_id)
);

create index if not exists user_e2ee_prekeys_available_idx
  on public.user_e2ee_prekeys (user_id, device_id, key_id)
  where consumed_at is null;

alter table public.user_e2ee_devices enable row level security;
alter table public.user_e2ee_prekeys enable row level security;

drop policy if exists user_e2ee_devices_select_auth on public.user_e2ee_devices;
create policy user_e2ee_devices_select_auth on public.user_e2ee_devices
  for select to authenticated using (true);

drop policy if exists user_e2ee_devices_insert_self on public.user_e2ee_devices;
create policy user_e2ee_devices_insert_self on public.user_e2ee_devices
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists user_e2ee_devices_update_self on public.user_e2ee_devices;
create policy user_e2ee_devices_update_self on public.user_e2ee_devices
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists user_e2ee_devices_delete_self on public.user_e2ee_devices;
create policy user_e2ee_devices_delete_self on public.user_e2ee_devices
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists user_e2ee_prekeys_select_auth on public.user_e2ee_prekeys;
create policy user_e2ee_prekeys_select_auth on public.user_e2ee_prekeys
  for select to authenticated using (true);

drop policy if exists user_e2ee_prekeys_insert_self on public.user_e2ee_prekeys;
create policy user_e2ee_prekeys_insert_self on public.user_e2ee_prekeys
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists user_e2ee_prekeys_delete_self on public.user_e2ee_prekeys;
create policy user_e2ee_prekeys_delete_self on public.user_e2ee_prekeys
  for delete to authenticated using (user_id = (select auth.uid()));

-- Atomically claim a recipient device bundle and pop at most one unconsumed one-time prekey
create or replace function public.claim_e2ee_prekey_bundle(
  p_target_user_id uuid,
  p_device_id text default null
)
returns table (
  device_id text,
  registration_id integer,
  identity_public_key text,
  signed_prekey_id integer,
  signed_prekey_public text,
  signed_prekey_signature text,
  prekey_id integer,
  prekey_public text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid := auth.uid();
  v_device public.user_e2ee_devices%rowtype;
  v_prekey public.user_e2ee_prekeys%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  for v_device in
    select d.*
    from public.user_e2ee_devices d
    where d.user_id = p_target_user_id
      and (p_device_id is null or d.device_id = p_device_id)
    order by d.updated_at desc
  loop
    select pk.* into v_prekey
    from public.user_e2ee_prekeys pk
    where pk.user_id = p_target_user_id
      and pk.device_id = v_device.device_id
      and pk.consumed_at is null
    order by pk.key_id asc
    limit 1
    for update skip locked;

    if found then
      update public.user_e2ee_prekeys pk
      set consumed_at = now()
      where pk.id = v_prekey.id;
    end if;

    device_id := v_device.device_id;
    registration_id := v_device.registration_id;
    identity_public_key := v_device.identity_public_key;
    signed_prekey_id := v_device.signed_prekey_id;
    signed_prekey_public := v_device.signed_prekey_public;
    signed_prekey_signature := v_device.signed_prekey_signature;
    prekey_id := v_prekey.key_id;
    prekey_public := v_prekey.public_key;
    return next;
  end loop;
end;
$$;

revoke all on function public.claim_e2ee_prekey_bundle(uuid, text) from public, anon;
grant execute on function public.claim_e2ee_prekey_bundle(uuid, text) to authenticated;

alter table public.messages
  add column if not exists encryption_version text
  check (encryption_version is null or encryption_version in ('signal_v1'));

alter table public.messages
  add column if not exists sender_device_id text;
