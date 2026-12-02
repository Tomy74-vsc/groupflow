insert into public.tenants (id, slug, name) values
  ('00000000-0000-4000-8000-000000000001', 'fixture-north', 'Fixture North'),
  ('00000000-0000-4000-8000-000000000002', 'fixture-south', 'Fixture South');

insert into public.tenant_settings (tenant_id)
select id from public.tenants where slug in ('fixture-north', 'fixture-south');
