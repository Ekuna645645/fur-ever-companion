-- New provider roles and their services, plus the support-chat operator role.
--
-- Own migration on purpose: a new enum value cannot be USED in the same
-- transaction that adds it. Everything that references these values lives in the
-- next migration.

-- Provider roles
alter type public.app_role add value if not exists 'pet_walker';
alter type public.app_role add value if not exists 'pet_trainer';
alter type public.app_role add value if not exists 'veterinarian';
alter type public.app_role add value if not exists 'vet_clinic';
-- Support-chat operator (granted by admins, like operator/super_admin)
alter type public.app_role add value if not exists 'operator';

-- Bookable services for the new provider roles
alter type public.service_type add value if not exists 'walking';
alter type public.service_type add value if not exists 'training';
alter type public.service_type add value if not exists 'vet_visit';
alter type public.service_type add value if not exists 'clinic';
