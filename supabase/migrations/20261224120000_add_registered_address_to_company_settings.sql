-- Migration: Add registered office address to company_settings
-- Description:
--   The Contact Us page shows both the current office and the registered office.
--   The registered office is one full address line, so it is stored in one column.
-- Date: 2026-12-24

alter table public.company_settings
  add column if not exists registered_address text;

-- Blank or very long values are rejected; NULL means it is not configured yet.
alter table public.company_settings
  drop constraint if exists company_settings_registered_address_check;
alter table public.company_settings
  add constraint company_settings_registered_address_check
  check (registered_address is null or char_length(btrim(registered_address)) between 1 and 300);

-- Fill the approved registered address on the existing row only; never replace a saved value.
update public.company_settings
set registered_address = '2182, 17th A Main, 5th C Cross, HAL 2nd Stage, Indiranagar, Bengaluru 560008'
where registered_address is null;

comment on column public.company_settings.registered_address is 'Registered office address shown on the Contact Us page. NULL means it is not configured';
