-- Migration: Add registered office address to company_settings
-- Description:
--   The Contact Us page shows both the current office and the registered office.
--   The registered office is stored in parts, like the current office:
--   street and locality, city, state and pincode.
--   The registered office is optional: NULL means it is not set, and the website does not show it.
-- Date: 2026-12-24

alter table public.company_settings
  add column if not exists registered_address text,
  add column if not exists registered_city text,
  add column if not exists registered_state text,
  add column if not exists registered_pincode text;

-- Same rules as the current office: no blank values, pincode is exactly 6 digits. NULL means not set.
alter table public.company_settings
  drop constraint if exists company_settings_registered_address_check,
  drop constraint if exists company_settings_registered_city_check,
  drop constraint if exists company_settings_registered_state_check,
  drop constraint if exists company_settings_registered_pincode_check;
alter table public.company_settings
  add constraint company_settings_registered_address_check
    check (registered_address is null or char_length(btrim(registered_address)) between 1 and 300),
  add constraint company_settings_registered_city_check
    check (registered_city is null or char_length(btrim(registered_city)) between 1 and 100),
  add constraint company_settings_registered_state_check
    check (registered_state is null or char_length(btrim(registered_state)) between 1 and 100),
  add constraint company_settings_registered_pincode_check
    check (registered_pincode is null or registered_pincode ~ '^[0-9]{6}$');

-- Fill the approved registered address on the existing row only when none of it is set yet;
-- never replace a saved value.
update public.company_settings
set registered_address = '2182, 17th A Main, 5th C Cross, HAL 2nd Stage, Indiranagar',
    registered_city = 'Bengaluru',
    registered_state = 'Karnataka',
    registered_pincode = '560008'
where registered_address is null
  and registered_city is null
  and registered_state is null
  and registered_pincode is null;

comment on column public.company_settings.registered_address is 'Registered office street and locality, shown on the website. NULL means it is not set';
comment on column public.company_settings.registered_city is 'Registered office city. NULL means it is not set';
comment on column public.company_settings.registered_state is 'Registered office state. NULL means it is not set';
comment on column public.company_settings.registered_pincode is 'Registered office 6-digit pincode. NULL means it is not set';
