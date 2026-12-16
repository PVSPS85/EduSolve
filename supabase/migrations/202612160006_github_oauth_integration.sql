-- Private tables for GitHub OAuth CSRF state validation and server-side token storage.
-- Accessed exclusively via service_role-only SECURITY DEFINER RPCs.

create table if not exists private.github_oauth_states (
  state text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.project_workspaces(id) on delete cascade,
  redirect_origin text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists private.github_oauth_tokens (
  workspace_id uuid primary key references public.project_workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  github_login text,
  access_token text not null,
  refresh_token text,
  token_type text,
  scope text,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

revoke all on private.github_oauth_states from public, anon, authenticated;
revoke all on private.github_oauth_tokens from public, anon, authenticated;
grant all on private.github_oauth_states to service_role;
grant all on private.github_oauth_tokens to service_role;

create or replace function public.internal_create_github_oauth_state(
  p_state text,
  p_user_id uuid,
  p_workspace_id uuid,
  p_redirect_origin text,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.github_oauth_states(state, user_id, workspace_id, redirect_origin, expires_at)
  values (p_state, p_user_id, p_workspace_id, p_redirect_origin, p_expires_at);
end;
$$;

create or replace function public.internal_consume_github_oauth_state(p_state text)
returns table (
  user_id uuid,
  workspace_id uuid,
  redirect_origin text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update private.github_oauth_states s
  set consumed_at = now()
  where s.state = p_state
    and s.consumed_at is null
    and s.expires_at > now()
  returning s.user_id, s.workspace_id, s.redirect_origin;
end;
$$;

create or replace function public.internal_upsert_github_oauth_token(
  p_workspace_id uuid,
  p_user_id uuid,
  p_github_login text,
  p_access_token text,
  p_refresh_token text,
  p_token_type text,
  p_scope text,
  p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.github_oauth_tokens(
    workspace_id, user_id, github_login, access_token, refresh_token, token_type, scope, expires_at, updated_at
  )
  values (
    p_workspace_id, p_user_id, p_github_login, p_access_token, p_refresh_token, p_token_type, p_scope, p_expires_at, now()
  )
  on conflict (workspace_id) do update set
    user_id = excluded.user_id,
    github_login = excluded.github_login,
    access_token = excluded.access_token,
    refresh_token = coalesce(excluded.refresh_token, private.github_oauth_tokens.refresh_token),
    token_type = excluded.token_type,
    scope = excluded.scope,
    expires_at = excluded.expires_at,
    updated_at = now();
end;
$$;

create or replace function public.internal_get_github_oauth_token(p_workspace_id uuid)
returns table (
  workspace_id uuid,
  user_id uuid,
  github_login text,
  access_token text,
  refresh_token text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select t.workspace_id, t.user_id, t.github_login, t.access_token, t.refresh_token, t.expires_at
  from private.github_oauth_tokens t
  where t.workspace_id = p_workspace_id;
end;
$$;

create or replace function public.internal_delete_github_oauth_token(p_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.github_oauth_tokens t where t.workspace_id = p_workspace_id;
end;
$$;

revoke all on function public.internal_create_github_oauth_state(text, uuid, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.internal_consume_github_oauth_state(text) from public, anon, authenticated;
revoke all on function public.internal_upsert_github_oauth_token(uuid, uuid, text, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.internal_get_github_oauth_token(uuid) from public, anon, authenticated;
revoke all on function public.internal_delete_github_oauth_token(uuid) from public, anon, authenticated;

grant execute on function public.internal_create_github_oauth_state(text, uuid, uuid, text, timestamptz) to service_role;
grant execute on function public.internal_consume_github_oauth_state(text) to service_role;
grant execute on function public.internal_upsert_github_oauth_token(uuid, uuid, text, text, text, text, text, timestamptz) to service_role;
grant execute on function public.internal_get_github_oauth_token(uuid) to service_role;
grant execute on function public.internal_delete_github_oauth_token(uuid) to service_role;
