begin;
select '1..1';
do $$
declare a uuid; b uuid; k uuid := gen_random_uuid(); one record; two record;
  templates jsonb := '{"receipt":{"subject":"Receipt","text":"Fixture"},"restaurant_notification":{"subject":"Inquiry","text":"Fixture"}}';
begin
  insert into public.tenants (slug,name) values ('delivery-a','Fixture A') returning id into a;
  insert into public.tenants (slug,name) values ('delivery-b','Fixture B') returning id into b;
  insert into public.tenant_settings values (a,'restaurant@example.invalid');
  perform inquiry_private.submit('delivery-b',k,'guest@example.invalid',8,'2030-02-02','delivery-b',true);
  perform inquiry_private.submit('delivery-a',k,'guest@example.invalid',8,'2030-02-02','delivery-a',true);
  perform inquiry_private.submit('delivery-a',k,'guest@example.invalid',8,'2030-02-02','delivery-a',true);
  if (select count(*) from public.email_outbox where tenant_id=a) <> 2
    or (select count(*) from public.email_outbox where tenant_id=b) <> 1
    or not exists(select from public.email_outbox where tenant_id=a and message_kind='restaurant_notification'
      and recipient='restaurant@example.invalid') then raise exception 'wrong intent routing'; end if;
  update public.email_outbox set next_attempt_at=now()+interval '2 days' where tenant_id<>b;
  select * into strict one from inquiry_private.claim_notification('from@example.invalid',templates);
  if exists(select from inquiry_private.claim_notification('new@example.invalid',templates)) then
    raise exception 'live lease claimed twice'; end if;
  update public.email_outbox set next_attempt_at=now() where tenant_id=b;
  select * into strict two from inquiry_private.claim_notification('changed@example.invalid','{}');
  if one.body is distinct from two.body or one.delivery_key<>two.delivery_key or one.ownership=two.ownership
    then raise exception 'unstable retry'; end if;
  perform inquiry_private.finish_notification(one.ownership,'sent',0);
  if exists(select from public.email_outbox where tenant_id=b and status='sent') then raise exception 'stale owner'; end if;
  perform inquiry_private.finish_notification(two.ownership,'retry',120);
  if not exists(select from public.email_outbox where tenant_id=b and status='pending' and next_attempt_at>=now()+interval '120 seconds')
    then raise exception 'backoff missing'; end if;
  update inquiry_private.delivery set first_claim=now()-interval '24 hours' where tenant_id=b;
  update public.email_outbox set next_attempt_at=now() where tenant_id=b;
  if exists(select from inquiry_private.claim_notification('from@example.invalid',templates)) then raise exception 'expired retry'; end if;
  if not exists(select from public.email_outbox where tenant_id=b and status='failed' and attempts=2)
    then raise exception 'ambiguous delivery not stopped'; end if;
  update public.email_outbox set next_attempt_at=now(),attempts=4 where tenant_id=a and message_kind='receipt';
  select * into strict one from inquiry_private.claim_notification('from@example.invalid',templates);
  perform inquiry_private.finish_notification(one.ownership,'retry',0);
  if not exists(select from public.email_outbox where tenant_id=a and message_kind='receipt' and attempts=5 and status='failed')
    then raise exception 'attempt cap missing'; end if;
  if has_function_privilege('groupflow_intake','inquiry_private.claim_notification(text,jsonb)','execute')
    or has_function_privilege('authenticated','inquiry_private.finish_notification(uuid,text,integer)','execute')
    then raise exception 'delivery permissions too broad'; end if;
end $$;
select 'ok 1 - transactional routing, replay, lease ownership, immutable retry and expiry';
rollback;
