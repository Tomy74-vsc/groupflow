#!/usr/bin/env bash
# Run inside the disposable GroupFlow DB container, before Auth or workers start.
set -euo pipefail
umask 077
work=$(mktemp -d)
export PATH="$(pg_config --bindir):$PATH"
cleanup() {
  if test -f "$work/data/postmaster.pid"; then pg_ctl -D "$work/data" -m immediate -w stop >/dev/null; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
socket=${GF_TEST_SOCKET:-/var/run/postgresql}
port=${GF_TEST_PORT:-5432}
[[ "$socket" == /* && "$socket" != *,* && "$port" =~ ^[0-9]+$ && -S "$socket/.s.PGSQL.$port" ]] || {
  echo 'Local fixture PostgreSQL socket required'; exit 1;
}
src=(-h "$socket" -p "$port" -U supabase_admin -d postgres)
schemas=(--schema=public --schema=auth --schema=gf_auth --schema=inquiry_private)
sql() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
# PostgreSQL records membership grantors. Preserve the source bootstrap identity
# (OID 10) so pg_dumpall can restore the original grant chains in a fresh cluster.
bootstrap=$(sql "${src[@]}" -c 'select rolname from pg_roles where oid=10')
case "$bootstrap" in supabase_admin|postgres) ;; *) echo 'Unexpected fixture bootstrap role'; exit 1 ;; esac
dst=(-h "$work" -p 55432 -U "$bootstrap" -d postgres)
# Assert the CI seed and empty admission queue before adding synthetic records.
sql "${src[@]}" <<'SQL'
do $$ begin
  if (select count(*) from public.tenants) <> 2 or exists(select from public.inquiries)
    or (select count(*) from public.tenants where slug in ('fixture-north','fixture-south')) <> 2
    then raise exception 'fresh two-tenant seed required'; end if;
end $$;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000010');
insert into public.memberships(tenant_id,user_id)
  select id,'10000000-0000-4000-8000-000000000010' from public.tenants where slug='fixture-north';
-- Exercise both generations in the same backup. No transport is running.
insert into inquiry_private.publications(tenant_id,revision)
  select id,id from public.tenants where slug='fixture-north';
do $$ declare venue uuid; result text; begin
  select id into strict venue from public.tenants where slug='fixture-north';
  perform set_config('groupflow.admission_v2',
    '{"organizer":"business","company":"Fixture","room":"salon","offer":"repas","consent":"v2","decision":"review"}',true);
  result := inquiry_private.submit('fixture-north@'||venue,gen_random_uuid(),'guest@example.invalid',8,null,'fixture-north',false);
  if result not like 'received:%' or inquiry_private.submit('fixture-south',gen_random_uuid(),'guest@example.invalid',
    8,'2030-02-02','fixture-south',true)<>'accepted' then raise exception 'fixture admission'; end if;
end $$;
insert into public.inquiry_notes(tenant_id,inquiry_id,body) select tenant_id,id,'Fixture note' from public.inquiries;
insert into public.inquiry_events(tenant_id,inquiry_id,event_type) select tenant_id,id,'fixture' from public.inquiries;
update public.tenants set active=false where slug='fixture-south';
SQL

# Snapshot every row/count in the selected schemas privately; compare schema, ACLs,
# policies and routines separately. Use a fixed pg_dump restrict key only in this drill.
snapshot() {
  local prefix=$1
  shift
  # Restoring assigns new catalog OIDs, which can change the TOC order. Compare
  # every definition by its pg_dump header, keeping the SQL order within each object.
  pg_dump "$@" "${schemas[@]}" --schema-only --no-acl --restrict-key=GF10Fixture |
    awk '/^-- Name: / { object=$0; line=0 }
         /^-- PostgreSQL database dump complete/ { object="footer"; line=0 }
         NF && $0!="--" { printf "%s\t%08d\t%s\n",object,++line,$0 }' |
    LC_ALL=C sort > "$work/$prefix.schema"
  # GRANT order and built-in initial ACLs affect pg_dump's rendering. Compare
  # actual privileges (including implicit defaults), grantors and grant options.
  sql "$@" <<'SQL' | LC_ALL=C sort > "$work/$prefix.grants"
with ns as (
  select * from pg_namespace where nspname in ('public','auth','gf_auth','inquiry_private')
), objects(schema_name,kind,identity,acl) as (
  select nspname,'schema',nspname,coalesce(nspacl,acldefault('n',nspowner)) from ns
  union all
  select nspname,'relation',relname,coalesce(relacl,acldefault(
    case when relkind='S' then 's'::"char" else 'r'::"char" end,relowner))
    from pg_class c join ns on ns.oid=c.relnamespace where relkind in ('r','p','v','m','S','f')
  union all
  select nspname,'column',relname||'.'||attname,attacl from pg_attribute a
    join pg_class c on c.oid=a.attrelid join ns on ns.oid=c.relnamespace where attacl is not null
  union all
  select nspname,'routine',p.oid::regprocedure::text,coalesce(proacl,acldefault('f',proowner))
    from pg_proc p join ns on ns.oid=p.pronamespace
  union all
  select nspname,'type',typname,coalesce(typacl,acldefault('T',typowner))
    from pg_type t join ns on ns.oid=t.typnamespace
  union all
  select nspname,'default',pg_get_userbyid(defaclrole)||':'||defaclobjtype::text,defaclacl
    from pg_default_acl d join ns on ns.oid=d.defaclnamespace
)
select schema_name,kind,identity,pg_get_userbyid(grantor),
  case when grantee=0 then 'PUBLIC' else pg_get_userbyid(grantee) end,privilege_type,is_grantable
from objects cross join lateral aclexplode(acl);
SQL
  sql "$@" > "$work/$prefix.rows" <<'SQL'
select format('select %L,count(*),md5(coalesce(string_agg(md5(to_jsonb(t)::text), %L order by md5(to_jsonb(t)::text)),%L)) from %I.%I t',
  schemaname||'.'||tablename,'','',schemaname,tablename)
from pg_tables where schemaname in ('public','auth','inquiry_private','gf_auth') order by schemaname,tablename
\gexec
select rolname,rolsuper,rolbypassrls,rolcanlogin,rolinherit from pg_roles
  where rolname in ('anon','authenticated','service_role','groupflow_intake','groupflow_delivery') order by 1;
select pg_get_userbyid(roleid),pg_get_userbyid(member),pg_get_userbyid(grantor),admin_option,inherit_option,set_option from pg_auth_members
  where pg_get_userbyid(roleid) in ('anon','authenticated','service_role','groupflow_intake','groupflow_delivery') order by 1,2;
SQL
  sql "$@" <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000010';
do $$ begin
  if (select count(*) from public.inquiries)<>1 or exists(select from public.tenants where slug<>'fixture-north')
    or has_table_privilege(current_user,'public.email_outbox','select') then raise exception 'RLS or grant mismatch'; end if;
end $$;
rollback;
SQL
}
snapshot before "${src[@]}"
pg_dump "${src[@]}" "${schemas[@]}" --format=custom --file="$work/application.dump"
# pg_dump treats PUBLIC USAGE on the public schema as an initdb baseline.
# Supabase reset recreates that schema; capture the source baseline explicitly.
sql "${src[@]}" > "$work/public-baseline.sql" <<'SQL'
select format('set role %I; grant usage on schema public to public; reset role;',pg_get_userbyid(grantor))
from pg_namespace n cross join lateral aclexplode(coalesce(nspacl,acldefault('n',nspowner)))
where nspname='public' and grantee=0 and privilege_type='USAGE';
SQL
pg_dumpall -h "$socket" -p "$port" -U supabase_admin --roles-only --no-role-passwords > "$work/roles.sql"
initdb -D "$work/data" -U "$bootstrap" -A trust --no-locale --encoding=UTF8 > /dev/null
pg_ctl -D "$work/data" -l "$work/server.log" -o "-k $work -p 55432 -c listen_addresses=''" -w start >/dev/null
# initdb already created precisely this role. Restore its ALTER and all grants.
sed "/^CREATE ROLE ${bootstrap};$/d" "$work/roles.sql" | sql "${dst[@]}" >/dev/null
sql "${dst[@]}" <<'SQL'
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
SQL
pg_restore "${dst[@]}" --clean --if-exists --exit-on-error --single-transaction "$work/application.dump"
sql "${dst[@]}" -f "$work/public-baseline.sql" >/dev/null
snapshot after "${dst[@]}"
cmp -s "$work/before.schema" "$work/after.schema" || { echo 'Object definitions differ'; exit 1; }
if ! cmp -s "$work/before.grants" "$work/after.grants"; then
  # Only emit counts by scope and privilege, never definitions or row values.
  diff -U 0 "$work/before.grants" "$work/after.grants" > "$work/grants.diff" || true
  awk -F '|' '/^[-+](public|auth|gf_auth|inquiry_private)\|/ {print $1,$2,($5=="PUBLIC"?"public":"role"),$6}' \
    "$work/grants.diff" | sort | uniq -c
  echo 'Grant comparison failed'
  exit 1
fi
cmp -s "$work/before.rows" "$work/after.rows" || { echo 'Row/count/role comparison failed'; exit 1; }
sql "${dst[@]}" <<'SQL'
-- The isolated restored cluster has the original roles and effective ACLs.
begin;
do $$ begin
  perform set_config('gx08.test_key',request_key::text,true),
    set_config('gx08.test_selector','fixture-north@'||tenant_id,true)
    from public.inquiries where date_flexible;
end $$;
set local role groupflow_intake;
do $$ declare replay text; begin
  perform set_config('groupflow.admission_v2',
    '{"organizer":"business","company":"Fixture","room":"salon","offer":"repas","consent":"v2","decision":"review"}',true);
  replay := inquiry_private.submit(current_setting('gx08.test_selector'),current_setting('gx08.test_key')::uuid,
    'guest@example.invalid',8,null,'fixture-north',false);
  if replay not like 'received:%' then raise exception 'restored intake role replay'; end if;
end $$;
rollback;
-- Exercise a subject export and scoped erasure on the recovered copy.
do $$ declare source_id uuid; entry public.inquiries%rowtype; begin
  select id into strict source_id from public.tenants where slug='fixture-north';
  select * into strict entry from public.inquiries where tenant_id=source_id;
  if entry.contact_email<>'guest@example.invalid'
    or (select count(*) from public.inquiry_notes where (tenant_id,inquiry_id)=(source_id,entry.id))<>1
    then raise exception 'export scope'; end if;
  if not entry.date_flexible or entry.requested_date is not null
    or not exists(select from inquiry_private.projects where (tenant_id,inquiry_id)=(source_id,entry.id) and offer_id='repas')
    or not exists(select from inquiry_private.admission_events where (tenant_id,inquiry_id)=(source_id,entry.id)
      and version=1 and event_type='inquiry.received') then raise exception 'restored V2 dossier'; end if;
  delete from inquiry_private.proofs where tenant_id=source_id and request_key=entry.request_key;
  delete from public.inquiries where (tenant_id,id)=(source_id,entry.id);
  if exists(select from public.inquiry_notes where tenant_id=source_id)
    or exists(select from public.inquiry_events where tenant_id=source_id)
    or exists(select from public.email_outbox where tenant_id=source_id)
    or exists(select from inquiry_private.projects where tenant_id=source_id)
    or exists(select from inquiry_private.admission_events where tenant_id=source_id)
    or exists(select from inquiry_private.delivery where tenant_id=source_id)
    or exists(select from inquiry_private.decisions where tenant_id=source_id)
    or exists(select from inquiry_private.proofs where tenant_id=source_id)
    or (select count(*) from public.inquiries where tenant_id<>source_id)<>1
    or (select count(*) from public.email_outbox where tenant_id<>source_id)<>1
    then raise exception 'erasure scope'; end if;
  -- Operational fallback on the recovered copy: run only the GF writer.
  if inquiry_private.submit('fixture-north',gen_random_uuid(),'fallback@example.invalid',8,
    current_date+10,'fallback',true)<>'accepted' or exists(select from inquiry_private.projects where tenant_id=source_id)
    then raise exception 'GF fallback'; end if;
end $$;
SQL
cleanup
trap - EXIT
test ! -e "$work"
echo 'PASS pg_dump/pg_restore into independent socket-only cluster; schema, grants, roles, RLS, counts and row state match. Scoped erasure passed. Backup and restored cluster removed.'
