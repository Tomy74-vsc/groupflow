begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(1);
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  revision uuid := gen_random_uuid(); selector text := 'published-room@' || revision::text;
begin
  insert into public.tenants(id,name,slug) values (a,'First room','published-room'),(b,'Second room','other-room');
  insert into inquiry_private.publications values(a,revision);
  if has_table_privilege('groupflow_intake','inquiry_private.publications','select')
    or has_table_privilege('groupflow_intake','public.establishment_presentations','select')
    or has_table_privilege('anon','inquiry_private.publications','select') then raise exception 'Publication grants'; end if;
  if not inquiry_private.is_active(selector) or not inquiry_private.is_active(selector || '@' || a::text)
    or inquiry_private.is_active(selector || '@' || b::text) then raise exception 'Binding'; end if;
  update public.tenants set active=false where id=a;
  if inquiry_private.is_active(selector) then raise exception 'Suspension'; end if;
  delete from public.tenants where id=a;
  update public.tenants set slug='published-room' where id=b;
  if inquiry_private.is_active(selector) then raise exception 'Stale publication'; end if;
end $$;
select pass('Publication revision is bound to the active owner, without table grants');
select * from finish();
rollback;
