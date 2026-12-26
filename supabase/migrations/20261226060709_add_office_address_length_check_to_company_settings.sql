-- Migration: Limit the current office address length in company_settings
-- Description:
--   The dashboard limits addresses to 300 characters in the form, but the database did not
--   enforce it for the current office. This adds the same rule the registered address already
--   has (20261224120000): not blank, and at most 300 characters after trimming.
--   office_address is NOT NULL, so the rule has no NULL case.
-- Date: 2026-12-26

alter table public.company_settings
  drop constraint if exists company_settings_office_address_check;
alter table public.company_settings
  add constraint company_settings_office_address_check
    check (char_length(btrim(office_address)) between 1 and 300);
