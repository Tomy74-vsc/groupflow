begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002');
insert into public.memberships (tenant_id, user_id)
select id, ('1' || substr(id::text, 2))::uuid from tenants where slug in ('fixture-north','fixture-south');

insert into inquiries (tenant_id, id, contact_email, party_size, requested_date)
select tenant_id, user_id, 'fixture@example.invalid', 4, date '2030-06-01' from memberships;
insert into inquiry_notes (tenant_id, inquiry_id, body)
select tenant_id, id, 'Test note' from inquiries;
insert into inquiry_events (tenant_id, inquiry_id, event_type)
select tenant_id, id, 'created' from inquiries;
insert into email_outbox (tenant_id, inquiry_id, message_kind, recipient)
select tenant_id, id, 'receipt', contact_email from inquiries;

-- All three child tables must reject a valid inquiry ID paired with the wrong tenant.
select throws_ok(format('insert into %I (tenant_id,inquiry_id,%s) values (%L,%L,%s)',
  tbl, cols, '00000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', vals),
  '23503', null, tbl || ' enforces tenant-consistent parent')
from (values ('inquiry_notes','body',$$'test'$$), ('inquiry_events','event_type',$$'created'$$),
             ('email_outbox','message_kind,recipient',$$'receipt','fixture@example.invalid'$$)) as cases(tbl,cols,vals);
select throws_ok($$update inquiries set party_size = 0$$, '23514', null, 'party size is positive');
select throws_ok($$insert into email_outbox (tenant_id,inquiry_id,message_kind,recipient)
  select tenant_id,inquiry_id,message_kind,recipient from email_outbox$$, '23505', null, 'delivery key is unique');

set local role anon;
select throws_ok(format('select * from %I', tbl), '42501', null, 'anonymous read denied on ' || tbl)
from unnest(array['tenants','memberships','tenant_settings','inquiries','inquiry_notes','inquiry_events','email_outbox']) as t(tbl);
select throws_ok(format('%s', cmd), '42501', null, 'anonymous write denied: ' || cmd)
from (values ('insert into inquiry_notes default values'), ('update inquiries set status = ''closed'''),
             ('delete from inquiries')) as cases(cmd);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select results_eq(format('select %I from %I', col, tbl),
  array['00000000-0000-4000-8000-000000000001'::uuid], 'north member sees only north on ' || tbl)
from (values ('tenants','id'), ('tenant_settings','tenant_id'), ('memberships','tenant_id'),
             ('inquiries','tenant_id'), ('inquiry_notes','tenant_id'), ('inquiry_events','tenant_id')) as cases(tbl,col);
select throws_ok('select * from email_outbox', '42501', null, 'delivery details are private');
select throws_ok($$insert into inquiry_notes (tenant_id,inquiry_id,body) values
  ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','test')$$,
  '42501', null, 'cannot add a south note');
select results_eq($$insert into inquiry_notes (tenant_id,inquiry_id,body) values
  ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','north note')
  returning body$$, array['north note'], 'can add a north note');
select is_empty($$update inquiries set status = 'closed' where tenant_id =
  '00000000-0000-4000-8000-000000000002' returning id$$, 'south inquiry cannot be updated');
select results_eq($$update inquiries set status = 'closed' where tenant_id =
  '00000000-0000-4000-8000-000000000001' returning status::text$$, array['closed'], 'can update north status');
select throws_ok($$delete from inquiries where tenant_id = '00000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'member cannot delete south inquiry');
select throws_ok($$insert into memberships (tenant_id,user_id) values
  ('00000000-0000-4000-8000-000000000002',auth.uid())$$, '42501', null, 'cannot self-enroll');
select throws_ok($$update inquiries set tenant_id = '00000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'cannot reassign inquiry');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select results_eq('select tenant_id, status::text from inquiries',
  $$values ('00000000-0000-4000-8000-000000000002'::uuid,'new')$$, 'south inquiry remains intact');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
select is_empty('select * from inquiries', 'user without a membership sees no inquiries');
reset role;
select * from finish();
rollback;
