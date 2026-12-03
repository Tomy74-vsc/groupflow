-- Enroll only new admissions. Historical intents have no dispatch record.
create table inquiry_private.delivery (
  tenant_id uuid not null,
  outbox_id uuid not null,
  token uuid,
  first_claim timestamptz,
  payload text,
  primary key (tenant_id, outbox_id),
  foreign key (tenant_id, outbox_id) references public.email_outbox on delete cascade
);

create function inquiry_private.enroll_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into inquiry_private.delivery (tenant_id,outbox_id) values (new.tenant_id,new.id);
  if new.message_kind = 'receipt' then
    insert into public.email_outbox (tenant_id,inquiry_id,message_kind,recipient)
      select new.tenant_id,new.inquiry_id,'restaurant_notification',btrim(notification_email)
      from public.tenant_settings where tenant_id = new.tenant_id and btrim(notification_email) <> ''
      on conflict (tenant_id,inquiry_id,message_kind) do nothing;
  end if;
  return null;
end $$;
create trigger enroll_notification after insert on public.email_outbox
  for each row execute function inquiry_private.enroll_notification();

-- Lock one eligible intent, snapshot wire bytes once, and use next_attempt_at as
-- the lease expiration. Exhausted/expired claims are consumed without dispatch.
create function inquiry_private.claim_notification(sender text, templates jsonb)
returns table (ownership uuid, delivery_key text, body text, remaining_ms integer)
language plpgsql security definer set search_path = '' as $$
declare item public.email_outbox%rowtype; state inquiry_private.delivery%rowtype;
begin
  select o.* into item from public.email_outbox o join inquiry_private.delivery d
    on (o.tenant_id,o.id) = (d.tenant_id,d.outbox_id)
    where o.status = 'pending' and o.next_attempt_at <= clock_timestamp()
    order by o.next_attempt_at,o.id limit 1 for update of o skip locked;
  if not found then return; end if;
  select * into strict state from inquiry_private.delivery
    where tenant_id=item.tenant_id and outbox_id=item.id;
  if item.attempts >= 5 or state.first_claim <= clock_timestamp() - interval '23 hours' then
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
    least(30000, floor(extract(epoch from (state.first_claim + interval '23 hours' - clock_timestamp()))*1000)::integer);
end $$;

create unique index delivery_token on inquiry_private.delivery(token) where token is not null;
create function inquiry_private.finish_notification(owner_token uuid, outcome text, retry_seconds integer)
returns void language plpgsql security definer set search_path = '' as $$
declare item public.email_outbox%rowtype; cutoff timestamptz; due timestamptz;
begin
  select o.* into item from public.email_outbox o join inquiry_private.delivery d
    on (o.tenant_id,o.id)=(d.tenant_id,d.outbox_id)
    where d.token=owner_token and o.status='pending' for update of o;
  if not found then return; end if;
  update inquiry_private.delivery set token=null where token=owner_token
    returning first_claim + interval '23 hours' into cutoff;
  if not found then return; end if;
  due := clock_timestamp() + make_interval(secs=>greatest(30 * (2 ^ (item.attempts-1))::integer,retry_seconds));
  update public.email_outbox set status=case
    when outcome='sent' then 'sent'::public.delivery_status
    when outcome='retry' and attempts<5 and due<cutoff then 'pending'::public.delivery_status
    else 'failed'::public.delivery_status end, next_attempt_at=due
    where tenant_id=item.tenant_id and id=item.id;
end $$;
create role groupflow_delivery nologin;
grant usage on schema inquiry_private to groupflow_delivery;
revoke all on function inquiry_private.enroll_notification(), inquiry_private.claim_notification(text,jsonb),
  inquiry_private.finish_notification(uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function inquiry_private.claim_notification(text,jsonb),
  inquiry_private.finish_notification(uuid,text,integer) to groupflow_delivery;
