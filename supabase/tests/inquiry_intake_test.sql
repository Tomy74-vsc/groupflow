begin;
select '1..1';
insert into public.tenants (slug,name) values ('intake-a','Fixture A'),('intake-b','Fixture B');
create function pg_temp.submit_fixture(slug text, key_suffix integer, proof text) returns boolean
language sql as $$
  select inquiry_private.submit(slug, ('00000000-0000-4000-8000-' || lpad(key_suffix::text,12,'0'))::uuid,
    'guest@example.invalid', 8, '2030-02-02', proof, true)
$$;
do $$
begin
  if not has_schema_privilege('groupflow_intake','inquiry_private','usage')
    or not has_function_privilege('groupflow_intake', 'inquiry_private.submit(text,uuid,text,integer,date,text,boolean)', 'execute')
    or has_table_privilege('groupflow_intake','public.inquiries','INSERT')
    or has_schema_privilege('anon','inquiry_private','usage')
    or has_schema_privilege('authenticated','inquiry_private','usage') then
    raise exception 'intake privileges too broad';
  end if;
  for i in 1..20 loop
    if not inquiry_private.reserve('intake-a') then raise exception 'premature limit'; end if;
  end loop;
  if inquiry_private.reserve('intake-a') or not inquiry_private.reserve('intake-b') then
    raise exception 'tenant quota mismatch';
  end if;
  if not pg_temp.submit_fixture('intake-a',1,'proof-a')
    or not pg_temp.submit_fixture('intake-a',1,'proof-a')
    or pg_temp.submit_fixture('intake-a',2,'proof-a')
    or pg_temp.submit_fixture('intake-b',1,'proof-a')
    or inquiry_private.submit('intake-a','00000000-0000-4000-8000-000000000001',
      'changed@example.invalid',8,'2030-02-02','proof-b',true) then
    raise exception 'retry or isolation failure';
  end if;
end $$;
update public.tenants set active=false where slug='intake-a';
-- Fail the outbox write inside a subtransaction and check that its inquiry rolled back.
alter table public.email_outbox add constraint intake_failure_fixture check (false) not valid;
do $$
begin
  if inquiry_private.reserve('intake-a') or pg_temp.submit_fixture('intake-a',3,'proof-c') then
    raise exception 'inactive tenant accepted';
  end if;
  begin
    perform pg_temp.submit_fixture('intake-b',4,'proof-d');
    raise exception 'expected outbox rejection';
  exception when check_violation then null;
  end;
end $$;
do $$
begin
  if (select count(*) from public.inquiries i join public.tenants t on t.id=i.tenant_id
      where t.slug in ('intake-a','intake-b')) <> 1
    or (select count(*) from public.email_outbox o join public.tenants t on t.id=o.tenant_id where t.slug='intake-a') <> 1
    or not exists (select from inquiry_private.decisions d join public.tenants t on t.id=d.tenant_id
      where t.slug='intake-a' and d.qualified and d.consent_version='inquiry-v1')
    or exists (select from inquiry_private.proofs where digest='proof-d') then
    raise exception 'atomic persistence mismatch';
  end if;
end $$;
select 'ok 1 - isolated intake, limits, replay, suspension and rollback';
rollback;
