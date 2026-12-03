-- Keep the intent identity after the transport no longer needs its contents.
alter table public.email_outbox alter column recipient drop not null;
alter table public.email_outbox add constraint pending_recipient
  check (status <> 'pending' or recipient is not null);

create function inquiry_private.scrub_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.recipient := null;
  update inquiry_private.delivery set payload=null, token=null
    where tenant_id=new.tenant_id and outbox_id=new.id;
  return new;
end $$;
revoke all on function inquiry_private.scrub_notification() from public, anon, authenticated, service_role;
create trigger scrub_notification before update on public.email_outbox
  for each row when (new.status <> 'pending') execute function inquiry_private.scrub_notification();

create function inquiry_private.suspend_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Even a lost response may represent acceptance. Preserve the intent as a tombstone.
  update public.email_outbox set status='failed'
    where tenant_id=new.id and status='pending' and attempts>0;
  return null;
end $$;
revoke all on function inquiry_private.suspend_notifications() from public, anon, authenticated, service_role;
create trigger suspend_notifications after update of active on public.tenants
  for each row when (old.active and not new.active) execute function inquiry_private.suspend_notifications();

-- Pre-migration attempts have no suspension history. Stop ambiguous attempts at cutover.
-- An admission proof can outlive an individual submission but belongs to its tenant.
delete from inquiry_private.proofs p where not exists (select from public.tenants t where t.id=p.tenant_id);
alter table inquiry_private.proofs add foreign key (tenant_id) references public.tenants on delete cascade;

update public.email_outbox o set status=case when o.status='sent' then o.status else 'failed' end
from public.inquiries i
where (o.tenant_id,o.inquiry_id)=(i.tenant_id,i.id)
  and (o.status<>'pending' or i.created_at <= now()-interval '23 hours'
    or o.attempts>0 or not exists
      (select from inquiry_private.delivery d where (d.tenant_id,d.outbox_id)=(o.tenant_id,o.id)));

create or replace function inquiry_private.claim_notification(sender text, templates jsonb)
returns table (ownership uuid, delivery_key text, body text, remaining_ms integer)
language plpgsql security definer set search_path = '' as $$
declare item public.email_outbox%rowtype; state inquiry_private.delivery%rowtype; cutoff timestamptz;
begin
  -- Bounded housekeeping also runs for suspended establishments and deferred retries.
  with expired as (
    select o.tenant_id,o.id from public.email_outbox o
      join public.inquiries i on (i.tenant_id,i.id)=(o.tenant_id,o.inquiry_id)
      where o.status='pending' and i.created_at <= clock_timestamp()-interval '23 hours'
      order by i.created_at,o.id limit 32 for update of o skip locked
  )
  update public.email_outbox o set status='failed' from expired e
    where (o.tenant_id,o.id)=(e.tenant_id,e.id);

  select o.* into item from public.email_outbox o
    join public.tenants t on t.id=o.tenant_id and t.active
    join inquiry_private.delivery d on (o.tenant_id,o.id)=(d.tenant_id,d.outbox_id)
    where o.status='pending' and o.next_attempt_at <= clock_timestamp()
    order by o.next_attempt_at,o.id limit 1 for share of t skip locked for update of o skip locked;
  if not found then return; end if;
  select * into strict state from inquiry_private.delivery where tenant_id=item.tenant_id and outbox_id=item.id;
  select least(created_at,state.first_claim) + interval '23 hours' into strict cutoff
    from public.inquiries where tenant_id=item.tenant_id and id=item.inquiry_id;
  if item.attempts>=5 or cutoff<=clock_timestamp() then
    update public.email_outbox set status='failed' where tenant_id=item.tenant_id and id=item.id;
    return;
  end if;
  update inquiry_private.delivery set token=gen_random_uuid(),
    first_claim=coalesce(first_claim,clock_timestamp()),
    payload=coalesce(payload,json_build_object('from',sender,'to',item.recipient,
      'subject',templates->item.message_kind->>'subject','text',templates->item.message_kind->>'text')::text)
    where tenant_id=item.tenant_id and outbox_id=item.id returning * into state;
  update public.email_outbox set attempts=attempts+1,next_attempt_at=clock_timestamp()+interval '30 seconds'
    where tenant_id=item.tenant_id and id=item.id;
  return query select state.token, item.tenant_id::text || '/' || item.id::text, state.payload,
    least(30000,floor(extract(epoch from (cutoff-clock_timestamp()))*1000)::integer);
end $$;

-- Retain the existing role and RPC signature. The start check and provider call
-- share a transaction so a committed suspension cannot race the transport.
drop function inquiry_private.finish_notification(uuid,text,integer);
create function inquiry_private.finish_notification(owner_token uuid, outcome text, retry_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare item public.email_outbox%rowtype; cutoff timestamptz; due timestamptz;
begin
  select o.* into item from inquiry_private.delivery d
    join public.email_outbox o on (o.tenant_id,o.id)=(d.tenant_id,d.outbox_id)
    join public.tenants t on t.id=o.tenant_id and t.active
    where d.token=owner_token and o.status='pending' for share of t for update of o;
  if not found then return false; end if;
  select least(i.created_at,d.first_claim) + interval '23 hours' into cutoff
    from inquiry_private.delivery d join public.inquiries i on i.tenant_id=d.tenant_id and i.id=item.inquiry_id
    where d.tenant_id=item.tenant_id and d.outbox_id=item.id and d.token=owner_token;
  if not found then return false; end if;
  if outcome='start' then
    return least(item.next_attempt_at,cutoff) > clock_timestamp()+interval '5 seconds';
  end if;
  update inquiry_private.delivery set token=null where token=owner_token;
  due := clock_timestamp() + make_interval(secs=>greatest(30 * (2 ^ (item.attempts-1))::integer,retry_seconds));
  update public.email_outbox set status=case
    when outcome='sent' then 'sent'::public.delivery_status
    when outcome='retry' and attempts<5 and due<cutoff then 'pending'::public.delivery_status
    else 'failed'::public.delivery_status end, next_attempt_at=due
    where tenant_id=item.tenant_id and id=item.id;
  return true;
end $$;
revoke all on function inquiry_private.finish_notification(uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function inquiry_private.finish_notification(uuid,text,integer) to groupflow_delivery;
