-- Optional for existing tenants. Existing table grants and RLS apply.
alter table public.tenants add column profile jsonb;
