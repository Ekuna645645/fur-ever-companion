-- Table-level privileges for the API roles.
--
-- Two independent gates guard every table: the GRANT decides whether a role may
-- touch the table at all, and RLS decides which rows it then sees. They are not
-- the same thing — a table with RLS policies but no GRANT returns
-- "permission denied for table ...", never rows.
--
-- Supabase auto-grants DML to anon/authenticated for objects created by the
-- `supabase_admin` role, but migrations run as `postgres`, whose default
-- privileges hand anon/authenticated only REFERENCES/TRIGGER/TRUNCATE. So every
-- table created by the earlier migrations is currently unreachable through the
-- API. Grant explicitly here.

grant usage on schema public to anon, authenticated;

-- authenticated is any signed-in user. RLS narrows every one of these to just
-- the rows they may see (their own bookings, the pool they qualify for, etc.),
-- so a broad table grant is safe — the policies do the real gatekeeping.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- anon is the logged-out visitor. The only thing they may read is the public
-- partner directory, and even there the "partners: anyone reads active" policy
-- limits them to active rows.
grant select on public.partners to anon;

-- So future migrations don't each have to repeat the grants above.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
