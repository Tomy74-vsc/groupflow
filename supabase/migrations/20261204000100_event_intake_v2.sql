-- No backfill. GF callers omit date_flexible and keep the original date constraint.
alter table public.inquiries add column date_flexible boolean not null default false,
  alter column requested_date drop not null,
  add constraint inquiry_schedule_consistent check (date_flexible = (requested_date is null));

create table inquiry_private.projects (
  tenant_id uuid not null,
  inquiry_id uuid not null,
  organizer text not null check (organizer in ('private','business')),
  company text check (company is null or (organizer='business' and length(company) between 1 and 120)),
  room_id text check (length(room_id) between 1 and 120),
  offer_id text check (length(offer_id) between 1 and 120),
  venue_zone text check (length(venue_zone) between 1 and 100),
  primary key (tenant_id,inquiry_id),
  foreign key (tenant_id,inquiry_id) references public.inquiries on delete cascade
);

-- Only T01/T02 have a producer. command_id is the admission key and the event
-- id of T01 is the opaque receipt reference. Never use it as an access token.
create table inquiry_private.admission_events (
  tenant_id uuid not null,
  inquiry_id uuid not null,
  version smallint not null,
  event_id uuid not null default gen_random_uuid(),
  command_id uuid not null,
  event_type text not null,
  occurred_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id,inquiry_id,version),
  unique (tenant_id,event_id),
  check ((version=1 and event_type='inquiry.received') or (version=2 and event_type='inquiry.qualified')),
  foreign key (tenant_id,inquiry_id) references inquiry_private.projects on delete cascade
);
alter table inquiry_private.projects enable row level security;
alter table inquiry_private.admission_events enable row level security;
revoke all on inquiry_private.projects,inquiry_private.admission_events
  from public, anon, authenticated, service_role, groupflow_intake, groupflow_delivery;

-- Preserve OID, signature, owner, SECURITY DEFINER, empty search_path and ACL.
-- Plain slug is the GF protocol. Only a locked published revision selects V2.
create or replace function inquiry_private.submit(p_slug text, p_key uuid, p_email text, p_size integer,
  p_date date, p_digest text, p_qualified boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  tenant uuid; entry public.inquiries%rowtype; project inquiry_private.projects%rowtype;
  v2 boolean := strpos(p_slug,'@')>0; meta jsonb; receipt uuid; consent text := 'inquiry-v1';
begin
  if v2 then
    if not inquiry_private.is_active(p_slug) then return 'unavailable'; end if;
    meta := nullif(current_setting('groupflow.admission_v2',true),'')::jsonb;
  end if;
  select id into tenant from public.tenants where slug=split_part(p_slug,'@',1) and active for update;
  if not found then return 'rejected'; end if;
  -- A verified proof can only authorize its original tenant/key during its lifetime.
  if exists(select from inquiry_private.proofs where digest=p_digest and expires_at >= statement_timestamp()
    and (tenant_id,request_key) is distinct from (tenant,p_key)) then return 'rejected'; end if;

  select * into entry from public.inquiries where tenant_id=tenant and request_key=p_key;
  if found then
    select * into project from inquiry_private.projects where (tenant_id,inquiry_id)=(tenant,entry.id);
    if v2 then
      select consent_version into consent from inquiry_private.decisions where (tenant_id,inquiry_id)=(tenant,entry.id);
      if project.inquiry_id is null or
        (entry.contact_email,entry.party_size,entry.requested_date,project.organizer,project.company,project.room_id,project.offer_id,consent)
        is distinct from (p_email,p_size,p_date,meta->>'organizer',meta->>'company',meta->>'room',meta->>'offer',meta->>'consent')
        then return 'conflict'; end if;
      select event_id into strict receipt from inquiry_private.admission_events
        where (tenant_id,inquiry_id,version)=(tenant,entry.id,1);
    elsif project.inquiry_id is not null or (entry.contact_email,entry.party_size,entry.requested_date)
      is distinct from (p_email,p_size,p_date) then return 'rejected'; end if;
  elsif v2 then
    consent := meta->>'consent';
    if meta->>'decision'='unavailable' then return 'unavailable'; end if;
    if (meta->>'decision' in ('qualified','review')) is not true
      or p_qualified is distinct from (meta->>'decision'='qualified')
      or (length(consent) between 1 and 120) is not true
      or (p_size between 1 and 1000) is not true or (length(p_email) between 1 and 254) is not true
      or (p_date is null and p_qualified) then return 'invalid'; end if;
    if p_date is not null and not exists(select from pg_catalog.pg_timezone_names where name=meta->>'zone')
      then return 'unavailable'; end if;
    if p_date < (transaction_timestamp() at time zone (meta->>'zone'))::date then return 'invalid'; end if;
  elsif p_date is null then return 'rejected';
  end if;

  -- Roll back transient proof/limiter changes on a concurrent denial or limit.
  delete from inquiry_private.proofs where digest in (
    select digest from inquiry_private.proofs where expires_at < statement_timestamp() order by expires_at limit 32
  );
  insert into inquiry_private.proofs values (p_digest,tenant,p_key,statement_timestamp()+interval '6 minutes')
    on conflict do nothing;
  if not found and not exists(select from inquiry_private.proofs where digest=p_digest
    and tenant_id=tenant and request_key=p_key and expires_at >= statement_timestamp()) then
    raise sqlstate 'GF001';
  end if;
  if entry.id is not null then
    return case when v2 then 'received:'||receipt else 'accepted' end;
  end if;

  insert into inquiry_private.admissions as a values (tenant,statement_timestamp(),1)
  on conflict (tenant_id) do update set
    admissions=case when a.window_start <= statement_timestamp()-interval '1 minute' then 1 else a.admissions+1 end,
    window_start=case when a.window_start <= statement_timestamp()-interval '1 minute' then statement_timestamp() else a.window_start end
  where a.admissions<20 or a.window_start <= statement_timestamp()-interval '1 minute';
  if not found then raise sqlstate 'GF002'; end if;
  insert into public.inquiries(tenant_id,request_key,contact_email,party_size,requested_date,date_flexible)
    values (tenant,p_key,p_email,p_size,p_date,p_date is null) returning * into entry;
  insert into inquiry_private.decisions(tenant_id,inquiry_id,qualified,consent_version)
    values (tenant,entry.id,p_qualified,consent);
  if v2 then
    insert into inquiry_private.projects values (tenant,entry.id,meta->>'organizer',
      meta->>'company',meta->>'room',meta->>'offer',meta->>'zone');
    insert into inquiry_private.admission_events(tenant_id,inquiry_id,command_id,version,event_type)
      values (tenant,entry.id,p_key,1,'inquiry.received') returning event_id into receipt;
    if p_qualified then
      insert into inquiry_private.admission_events(tenant_id,inquiry_id,command_id,version,event_type)
        values (tenant,entry.id,p_key,2,'inquiry.qualified');
    end if;
  end if;
  insert into public.email_outbox(tenant_id,inquiry_id,message_kind,recipient) values (tenant,entry.id,'receipt',p_email);
  return case when v2 then 'received:'||receipt else 'accepted' end;
exception when sqlstate 'GF001' then return 'rejected';
          when sqlstate 'GF002' then return 'limited';
end $$;
