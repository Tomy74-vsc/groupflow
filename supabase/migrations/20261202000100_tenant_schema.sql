create type public.inquiry_status as enum ('new', 'in_progress', 'closed');
create type public.delivery_status as enum ('pending', 'sent', 'failed');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> ''),
  active boolean not null default true
);

create table public.tenant_settings (
  tenant_id uuid primary key references public.tenants on delete cascade,
  notification_email text
);

create table public.memberships (
  tenant_id uuid not null references public.tenants on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (tenant_id, user_id)
);
create index memberships_by_user on public.memberships (user_id, tenant_id);

create table public.inquiries (
  tenant_id uuid not null references public.tenants on delete cascade,
  id uuid not null default gen_random_uuid(),
  request_key uuid not null default gen_random_uuid(),
  contact_email text not null check (btrim(contact_email) <> ''),
  party_size integer not null check (party_size > 0),
  requested_date date not null,
  status public.inquiry_status not null default 'new',
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  unique (tenant_id, request_key)
);
create index inquiries_by_status on public.inquiries (tenant_id, status, created_at desc);

create table public.inquiry_notes (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  inquiry_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, inquiry_id) references public.inquiries on delete cascade
);
create index notes_by_inquiry on public.inquiry_notes (tenant_id, inquiry_id, created_at);

create table public.inquiry_events (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  inquiry_id uuid not null,
  event_type text not null check (btrim(event_type) <> ''),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, inquiry_id) references public.inquiries on delete cascade
);
create index events_by_inquiry on public.inquiry_events (tenant_id, inquiry_id, created_at);

create table public.email_outbox (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  inquiry_id uuid not null,
  message_kind text not null check (message_kind in ('receipt', 'restaurant_notification')),
  recipient text not null check (btrim(recipient) <> ''),
  status public.delivery_status not null default 'pending',
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  primary key (tenant_id, id),
  unique (tenant_id, inquiry_id, message_kind),
  foreign key (tenant_id, inquiry_id) references public.inquiries on delete cascade
);
create index email_outbox_pending on public.email_outbox (next_attempt_at) where status = 'pending';

-- Supabase installs default API grants. Start each table with explicit privileges.
do $$
declare
  relation text;
begin
  foreach relation in array array['tenants','tenant_settings','memberships','inquiries',
                                  'inquiry_notes','inquiry_events','email_outbox'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', relation);
    execute format('grant select, insert, update, delete on public.%I to service_role', relation);
  end loop;
end
$$;

grant select on public.memberships, public.tenants, public.tenant_settings, public.inquiries,
                public.inquiry_notes, public.inquiry_events to authenticated;
grant update (status) on public.inquiries to authenticated;
grant insert (tenant_id, inquiry_id, body) on public.inquiry_notes to authenticated;

create policy own_memberships on public.memberships for select to authenticated
  using (user_id = (select auth.uid()));

create policy member_reads_tenant on public.tenants for select to authenticated
  using (id in (select tenant_id from public.memberships));

do $$
declare
  relation text;
begin
  foreach relation in array array['tenant_settings','inquiries','inquiry_notes','inquiry_events'] loop
    execute format('create policy member_reads on public.%I for select to authenticated
                    using (tenant_id in (select tenant_id from public.memberships))', relation);
  end loop;
end
$$;

create policy member_changes_status on public.inquiries for update to authenticated
  using (tenant_id in (select tenant_id from public.memberships))
  with check (tenant_id in (select tenant_id from public.memberships));

create policy member_adds_note on public.inquiry_notes for insert to authenticated
  with check (tenant_id in (select tenant_id from public.memberships));
