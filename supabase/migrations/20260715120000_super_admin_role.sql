-- Add the super_admin role.
--
-- This lives in its own migration on purpose: Postgres will not let a new enum
-- value be *used* in the same transaction that adds it ("unsafe use of new value
-- ... of enum type"). The functions and policies that reference 'super_admin'
-- are in the next migration, which runs as a separate transaction.

alter type public.app_role add value if not exists 'super_admin';
