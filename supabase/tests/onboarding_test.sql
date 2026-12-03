begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();
insert into establishment_presentations select id, '{}'::jsonb from tenants
where slug in ('fixture-north', 'fixture-south');
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000008');
insert into memberships select id, '10000000-0000-4000-8000-000000000008'::uuid,
  case slug when 'fixture-north' then 'operator' else 'member' end
  from tenants where slug in ('fixture-north', 'fixture-south');
set local role anon;
select throws_ok('select presentation from establishment_presentations','42501',null,'anonymous profile read denied');
select throws_ok('delete from establishment_presentations','42501',null,'anonymous delete denied');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000008';
select results_eq('select tenant_id from establishment_presentations',
  array['00000000-0000-4000-8000-000000000001'::uuid], 'only active operator sees presentation');
select throws_ok('update establishment_presentations set presentation = null','42501',null,'operator edit denied');
reset role;
update tenants set active=false where slug='fixture-north';
set local role authenticated;
select is_empty('select tenant_id from establishment_presentations','suspended operator cannot read');
reset role;
set local role service_role;
select throws_ok('select presentation from establishment_presentations','42501',null,'no service-role grant');
reset role;
select is((select count(*) from establishment_presentations where presentation='{}'),2::bigint,'denials left both rows intact');
select * from finish();
rollback;
