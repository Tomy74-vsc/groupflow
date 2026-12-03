begin;
select '1..1';
do $$
declare key uuid:=gen_random_uuid(); claim record; venue uuid;
begin
  insert into public.tenants(slug,name) values ('retention-fixture','Fixture') returning id into venue;
  perform inquiry_private.submit('retention-fixture',key,'guest@example.invalid',8,'2030-02-02',key::text,true);
  select * into strict claim from inquiry_private.claim_notification('from@example.invalid','{}');
  update public.tenants set active=false where id=venue;
  update public.tenants set active=true where id=venue;
  if inquiry_private.finish_notification(claim.ownership,'start',0)
    or inquiry_private.finish_notification(claim.ownership,'sent',0)
    or exists(select from inquiry_private.claim_notification('from@example.invalid','{}'))
    then raise exception 'superseded reservation usable after reactivation'; end if;
  perform inquiry_private.submit('retention-fixture',key,'guest@example.invalid',8,'2030-02-02',key::text,true);
  perform inquiry_private.submit('retention-fixture',gen_random_uuid(),'guest@example.invalid',8,'2030-02-02','fresh',true);
  update public.tenants set active=false where id=venue;
  update public.inquiries set created_at=now()-interval '24 hours' where tenant_id=venue;
  update public.email_outbox set next_attempt_at=now()+interval '2 days' where tenant_id=venue;
  if exists(select from inquiry_private.claim_notification('from@example.invalid','{}'))
    then raise exception 'suspended expired intent claimed'; end if;
  if (select count(*) from public.email_outbox where tenant_id=venue and status='failed' and recipient is null)<>2
    or exists(select from inquiry_private.delivery where tenant_id=venue and (payload is not null or token is not null))
    then raise exception 'retention or deduplication failure'; end if;
  if has_table_privilege('groupflow_delivery','public.email_outbox','select')
    or has_function_privilege('authenticated','inquiry_private.scrub_notification()','execute')
    or has_function_privilege('groupflow_intake','inquiry_private.suspend_notifications()','execute')
    then raise exception 'unexpected access'; end if;
end $$;
select 'ok 1 - held and expired receipts, stale reservation, terminal redaction and deduplication';
rollback;
