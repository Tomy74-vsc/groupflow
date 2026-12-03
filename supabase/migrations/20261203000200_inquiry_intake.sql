-- Only a dedicated server login provisioned separately may assume this role.
create role groupflow_intake nologin;
create schema inquiry_private;
revoke all on schema inquiry_private from public, anon, authenticated, service_role;
grant usage on schema inquiry_private to groupflow_intake;

create table inquiry_private.attempts (
  tenant_id uuid primary key references public.tenants on delete cascade,
  window_start timestamptz not null,
  attempts integer not null
);
create table inquiry_private.proofs (
  digest text primary key,
  tenant_id uuid not null,
  request_key uuid not null,
  expires_at timestamptz not null
);
create index proofs_by_expiry on inquiry_private.proofs (expires_at);
create table inquiry_private.decisions (
  tenant_id uuid not null,
  inquiry_id uuid not null,
  qualified boolean not null,
  consent_version text not null,
  primary key (tenant_id, inquiry_id),
  foreign key (tenant_id, inquiry_id) references public.inquiries on delete cascade
);

create function inquiry_private.is_active(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tenants where slug = p_slug and active)
$$;

create function inquiry_private.reserve(p_slug text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare tenant uuid;
begin
  select id into tenant from public.tenants where slug = p_slug and active;
  if not found then return false; end if;
  insert into inquiry_private.attempts as a values (tenant, statement_timestamp(), 1)
  on conflict (tenant_id) do update set
    attempts = case when a.window_start <= statement_timestamp() - interval '1 minute' then 1 else a.attempts + 1 end,
    window_start = case when a.window_start <= statement_timestamp() - interval '1 minute' then statement_timestamp() else a.window_start end
  where a.attempts < 20 or a.window_start <= statement_timestamp() - interval '1 minute';
  return found;
end $$;

create function inquiry_private.submit(p_slug text, p_key uuid, p_email text, p_size integer,
  p_date date, p_digest text, p_qualified boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare tenant uuid; entry public.inquiries%rowtype;
begin
  select id into tenant from public.tenants where slug = p_slug and active for update;
  if not found then return false; end if;
  delete from inquiry_private.proofs where digest in (
    select digest from inquiry_private.proofs where expires_at < statement_timestamp() order by expires_at limit 32
  );
  insert into inquiry_private.proofs values (p_digest, tenant, p_key, statement_timestamp() + interval '6 minutes')
    on conflict do nothing;
  if not found and not exists (select 1 from inquiry_private.proofs
    where digest = p_digest and tenant_id = tenant and request_key = p_key) then return false; end if;
  select * into entry from public.inquiries where tenant_id = tenant and request_key = p_key;
  if found then
    return entry.contact_email = p_email and entry.party_size = p_size and entry.requested_date = p_date;
  end if;
  insert into public.inquiries (tenant_id,request_key,contact_email,party_size,requested_date)
    values (tenant,p_key,p_email,p_size,p_date) returning * into entry;
  insert into inquiry_private.decisions values (tenant,entry.id,p_qualified,'inquiry-v1');
  insert into public.email_outbox (tenant_id,inquiry_id,message_kind,recipient)
    values (tenant,entry.id,'receipt',p_email);
  return true;
end $$;
revoke all on all functions in schema inquiry_private from public, anon, authenticated, service_role;
grant execute on all functions in schema inquiry_private to groupflow_intake;
