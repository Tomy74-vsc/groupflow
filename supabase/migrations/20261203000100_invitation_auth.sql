alter table public.memberships add column role text not null default 'member'
  check (role in ('member', 'operator'));

create schema if not exists gf_auth;
revoke all on schema gf_auth from public, anon, authenticated;

-- The definer reads tenants without entering the tenant -> membership policy again.
create function gf_auth.tenant_active(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.tenants where id = target and active)
$$;
revoke all on function gf_auth.tenant_active(uuid) from public, anon;
grant execute on function gf_auth.tenant_active(uuid) to authenticated;
alter policy own_memberships on public.memberships
  using (user_id = (select auth.uid()) and gf_auth.tenant_active(tenant_id));

create table gf_auth.invite_requests (
  ticket uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  operator_id uuid not null,
  email text not null unique,
  expires_at timestamptz not null default now() + interval '5 minutes',
  foreign key (tenant_id, operator_id) references public.memberships on delete cascade
);
revoke all on gf_auth.invite_requests from public, anon, authenticated;

create function public.prepare_invite(target uuid, actor uuid, recipient text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  if not exists (select 1 from public.memberships m join public.tenants t on t.id = m.tenant_id
      where t.id = target and t.active and m.user_id = actor and m.role = 'operator') then
    raise insufficient_privilege;
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = lower(trim(recipient))
      and not exists (select 1 from public.memberships m where m.user_id = u.id and m.tenant_id = target)) then
    raise insufficient_privilege;
  end if;
  delete from gf_auth.invite_requests where expires_at <= now();
  insert into gf_auth.invite_requests as pending (tenant_id, operator_id, email)
    values (target, actor, lower(trim(recipient)))
    on conflict (email) do update set expires_at = excluded.expires_at
      where pending.operator_id = excluded.operator_id and pending.tenant_id = excluded.tenant_id
    returning ticket into result;
  if result is null then raise insufficient_privilege; end if;
  return result;
end $$;
revoke all on function public.prepare_invite(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.prepare_invite(uuid,uuid,text) to service_role;

-- Metadata carries an opaque lookup ticket. All authority comes from database rows.
create function gf_auth.enroll_invitee() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  invitation gf_auth.invite_requests;
begin
  if new.raw_user_meta_data->>'groupflow_ticket' is null then return new; end if;
  delete from gf_auth.invite_requests where ticket = (new.raw_user_meta_data->>'groupflow_ticket')::uuid
    and email = lower(new.email) and expires_at > now() returning * into invitation;
  perform 1 from public.memberships m join public.tenants t on t.id = m.tenant_id
    where t.id = invitation.tenant_id and t.active and m.user_id = invitation.operator_id
    and m.role = 'operator' for share of m,t;
  if not found then raise insufficient_privilege; end if;
  insert into public.memberships (tenant_id,user_id) values (invitation.tenant_id,new.id);
  return new;
end $$;
revoke all on function gf_auth.enroll_invitee() from public, anon, authenticated;
create trigger enroll_groupflow_invitee after insert on auth.users
  for each row execute function gf_auth.enroll_invitee();
