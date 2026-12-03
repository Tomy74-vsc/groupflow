begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id) values ('10000000-0000-4000-8000-000000000001');
insert into memberships (tenant_id,user_id,role) values
  ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','operator'),
  ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','member');
insert into auth.users (id) values ('10000000-0000-4000-8000-000000000003');
insert into memberships (tenant_id,user_id,role) values
  ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','operator');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select throws_ok($$select prepare_invite(null,null,'fixture@example.invalid')$$,
  '42501', null, 'session clients cannot reserve invites directly');
reset role;

set local role service_role;
select throws_ok($$select prepare_invite('00000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001','fixture@example.invalid')$$,
  '42501', null, 'operator of another tenant cannot invite as ordinary member');
select set_config('test.ticket',prepare_invite('00000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001','fixture@example.invalid')::text,true);
select ok(prepare_invite('00000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001','fixture@example.invalid')::text = current_setting('test.ticket'),
  'same operator can immediately retry an unconsumed reservation');
select throws_ok($$select prepare_invite('00000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003','fixture@example.invalid')$$,
  '42501',null,'another authorized operator cannot take over the pending email');
reset role;
select throws_ok($$insert into auth.users(id,email,raw_user_meta_data) values
  (gen_random_uuid(),'other@example.invalid',jsonb_build_object('groupflow_ticket',current_setting('test.ticket')))$$,
  '42501',null,'ticket is bound to the invited email');
insert into auth.users(id,email,raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000002','fixture@example.invalid',
   jsonb_build_object('groupflow_ticket',current_setting('test.ticket'),'role','operator'));
select results_eq($$select role from memberships where user_id='10000000-0000-4000-8000-000000000002'$$,
  array['member'], 'invite creates ordinary membership regardless of metadata');

select set_config('test.pending',prepare_invite('00000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001','pending@example.invalid')::text,true);
update tenants set active=false where slug='fixture-north';
select throws_ok($$insert into auth.users(id,email,raw_user_meta_data) values
  (gen_random_uuid(),'pending@example.invalid',jsonb_build_object('groupflow_ticket',current_setting('test.pending')))$$,
  '42501',null,'suspension between authorization and delivery rolls back enrollment');
set local role authenticated;
select is_empty($$select role from memberships where tenant_id='00000000-0000-4000-8000-000000000001'$$,
  'suspended tenant hides membership');
select is_empty($$select * from tenant_settings where tenant_id='00000000-0000-4000-8000-000000000001'$$,
  'suspension also restricts tenant data');
set local role service_role;
select throws_ok($$select prepare_invite('00000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001','other@example.invalid')$$,
  '42501',null,'suspended operator cannot invite');
reset role;
select * from finish();
rollback;
