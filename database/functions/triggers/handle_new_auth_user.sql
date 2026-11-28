-- Trigger Function: private.handle_new_auth_user
-- Purpose: Triggered upon insertion to auth.users. Safely creates initial public.profiles row.

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'EduSolve Member');
  insert into public.profiles (id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
