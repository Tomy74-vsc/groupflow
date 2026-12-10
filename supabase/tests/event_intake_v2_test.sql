begin;
select '1..1';
insert into inquiry_private.publications(tenant_id,revision)
select id,id from public.tenants where slug in ('fixture-north','fixture-south');
update public.tenant_settings set notification_email='venue@example.invalid'
where tenant_id='00000000-0000-4000-8000-000000000001';

create function pg_temp.admit(slug text, k int, proof text, meta jsonb, fixed boolean default false)
returns text language plpgsql as $$
declare selector text; begin
  selector := slug || '@00000000-0000-4000-8000-' || case slug when 'fixture-north' then '000000000001' else '000000000002' end;
  perform set_config('groupflow.admission_v2',meta::text,true);
  return inquiry_private.submit(selector,('aaaaaaaa-0000-4000-8000-'||lpad(k::text,12,'0'))::uuid,
    'guest@example.invalid',8,case when fixed then current_date+10 end,proof,meta->>'decision'='qualified');
end $$;

do $$
declare
  north uuid := '00000000-0000-4000-8000-000000000001';
  south uuid := '00000000-0000-4000-8000-000000000002';
  meta jsonb := '{"organizer":"business","company":"Fixture","consent":"v2","room":"salon","offer":"repas","decision":"review"}';
  first_receipt text; second_receipt text; role_name text;
begin
  foreach role_name in array array['anon','authenticated','service_role','groupflow_intake','groupflow_delivery'] loop
    if has_table_privilege(role_name,'inquiry_private.projects','SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege(role_name,'inquiry_private.admission_events','SELECT,INSERT,UPDATE,DELETE')
      then raise exception 'private project or event grants'; end if;
  end loop;
  if inquiry_private.submit('fixture-south',gen_random_uuid(),'legacy@example.invalid',8,current_date,'gf-key',true)<>'accepted'
    then raise exception 'legacy admission'; end if;
  first_receipt := pg_temp.admit('fixture-north',1,'proof1',meta);
  if first_receipt !~ '^received:[0-9a-f-]{36}$'
    or pg_temp.admit('fixture-north',1,'proof2',meta||'{"decision":"invalid"}') is distinct from first_receipt
    or pg_temp.admit('fixture-north',1,'offer-change',meta||'{"offer":"autre"}') <> 'conflict'
    or pg_temp.admit('fixture-north',1,'room-change',meta||'{"room":"autre"}') <> 'conflict'
    or pg_temp.admit('fixture-south',1,'proof1',meta) <> 'rejected'
    or pg_temp.admit('fixture-south',2,'unpublished',meta||'{"decision":"invalid"}') <> 'invalid'
    then raise exception 'receipt, conflict or isolation'; end if;
  if (select count(*) from public.email_outbox where tenant_id=north)<>2
    or (select count(*) from inquiry_private.admission_events where tenant_id=north)<>1
    or (select admissions from inquiry_private.admissions where tenant_id=north)<>1
    or not exists(select from public.inquiries where tenant_id=north and requested_date is null and date_flexible)
    or not exists(select from inquiry_private.projects where tenant_id=north and room_id='salon' and offer_id='repas')
    or exists(select from inquiry_private.projects where tenant_id=south)
    or exists(select from inquiry_private.proofs where digest in ('unpublished','room-change','offer-change'))
    then raise exception 'replay or denial side effects'; end if;
  second_receipt := pg_temp.admit('fixture-south',1,'proof3',meta||'{"decision":"qualified","zone":"America/Los_Angeles"}',true);
  if second_receipt not like 'received:%' or second_receipt=first_receipt
    or (select array_agg(event_type order by version) from inquiry_private.admission_events where tenant_id=south)
       is distinct from array['inquiry.received','inquiry.qualified']
    or (select count(*) from public.email_outbox where tenant_id=south and message_kind='receipt')<>2
    or not exists(select from public.inquiries where tenant_id=south and contact_email='legacy@example.invalid' and requested_date=current_date)
    then raise exception 'independent tenant, legacy or qualification'; end if;

  alter table public.email_outbox add constraint fixture_no_new_writes check(false) not valid;
  begin
    perform pg_temp.admit('fixture-north',2,'late-failure',meta);
    raise exception 'expected simulated failure';
  exception when check_violation then null;
  end;
  if exists(select from inquiry_private.proofs where digest='late-failure')
    or (select count(*) from inquiry_private.projects where tenant_id=north)<>1
    or (select count(*) from inquiry_private.admission_events where tenant_id=north)<>1
    or (select count(*) from inquiry_private.decisions where tenant_id=north)<>1
    or (select count(*) from public.inquiries where tenant_id=north)<>1
    or (select admissions from inquiry_private.admissions where tenant_id=north)<>1
    then raise exception 'partial commit'; end if;
  update public.tenants set active=false where id=north;
  if pg_temp.admit('fixture-north',1,'suspended',meta)<>'unavailable'
    or exists(select from inquiry_private.proofs where digest='suspended') then raise exception 'suspension'; end if;
end $$;
-- A member of the active south tenant cannot read or change the north dossier.
insert into auth.users(id) values ('20000000-0000-4000-8000-000000000002');
insert into public.memberships(tenant_id,user_id)
values ('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
update public.tenants set active=true where slug='fixture-north';
set local role authenticated;
set local request.jwt.claim.sub='20000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select from public.inquiries where date_flexible) or (select count(*) from public.inquiries)<>2
    then raise exception 'RLS visibility'; end if;
  update public.inquiries set status='closed' where tenant_id='00000000-0000-4000-8000-000000000001';
  if found then raise exception 'cross-tenant status write'; end if;
  begin perform 1 from inquiry_private.projects; raise exception 'private preference read';
    exception when insufficient_privilege then null; end;
  begin perform 1 from public.email_outbox; raise exception 'private intention read';
    exception when insufficient_privilege then null; end;
end $$;
reset role;
alter table public.email_outbox drop constraint fixture_no_new_writes;
-- Supabase's pgTAP runner cannot assume the private intake role. Check its
-- effective grant here; the restore drill also invokes submit as that role.
do $$ declare result text; begin
  if not has_function_privilege('groupflow_intake',
    'inquiry_private.submit(text,uuid,text,integer,date,text,boolean)','EXECUTE') then
    raise exception 'missing intake capability'; end if;
  result := pg_temp.admit('fixture-north',1,'proof1',
    '{"organizer":"business","company":"Fixture","consent":"v2","room":"salon","offer":"repas","decision":"review"}');
  if result not like 'received:%' then raise exception 'authorized replay'; end if;
  if pg_temp.admit('fixture-north',3,'private-first','{"organizer":"private","consent":"v2","decision":"review"}')
    not like 'received:%' then raise exception 'minimal private admission'; end if;
  if pg_temp.admit('fixture-south',4,'business-first','{"organizer":"business","consent":"v2","decision":"review"}')
    not like 'received:%' then raise exception 'optional business name'; end if;
end $$;
reset role;
select 'ok 1 - GF history, V2 receipt, isolation, scoped replay, events, intentions and atomic rollback';
rollback;
