-- Keep the validated presentation separate from member-readable tenant rows.
create table public.establishment_presentations (
  tenant_id uuid primary key references public.tenants on delete cascade,
  presentation jsonb not null
);
alter table public.establishment_presentations enable row level security;
revoke all on public.establishment_presentations from public, anon, authenticated, service_role;
grant select on public.establishment_presentations to authenticated;
create policy operator_preview on public.establishment_presentations for select to authenticated
using (exists (select 1 from public.memberships m
  where m.tenant_id = establishment_presentations.tenant_id and m.role = 'operator'
    and m.user_id = (select auth.uid())));
