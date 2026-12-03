-- Owner-written binding. Existing intake clients can only ask a yes/no question.
create table inquiry_private.publications (
  tenant_id uuid primary key references public.tenants on delete cascade,
  revision uuid not null unique
);
revoke all on inquiry_private.publications from public, anon, authenticated, service_role, groupflow_intake, groupflow_delivery;

-- A former URL requires explicit republication even if its slug returns.
create function inquiry_private.withdraw_on_rename() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from inquiry_private.publications where tenant_id = new.id;
  return new;
end $$;
revoke all on function inquiry_private.withdraw_on_rename() from public, anon, authenticated, service_role;
create trigger withdraw_on_rename after update of slug on public.tenants
  for each row when (old.slug is distinct from new.slug)
  execute function inquiry_private.withdraw_on_rename();

-- CREATE OR REPLACE preserves the existing function ACL. Plain slugs retain
-- their legacy meaning. The server uses slug@revision for manifest entries.
create or replace function inquiry_private.is_active(p_slug text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if strpos(p_slug, '@') = 0 then
    return exists (select from public.tenants where slug = p_slug and active);
  end if;
  perform 1 from public.tenants t join inquiry_private.publications p on p.tenant_id = t.id
    where t.slug = split_part(p_slug, '@', 1) and t.active
      and p_slug in (t.slug || '@' || p.revision::text, t.slug || '@' || p.revision::text || '@' || t.id::text)
    for update of t for share of p;
  -- In the submission transaction these locks outlive the check and cover
  -- the existing submit() call, including withdrawal or slug reassignment.
  return found;
end $$;
