-- Restore the approved defaults from the original ee2b10f seed.
-- Seed only an empty table; never replace existing dashboard edits.
insert into public.company_settings (
  office_address, city, state, pincode, logo_url,
  registered_address, registered_city, registered_state, registered_pincode
)
select
  '#143, 10th Cross Road, Binnamangala, Stage 1, Indiranagar',
  'Bengaluru',
  'Karnataka',
  '560038',
  'https://media.rareminds.in/company-settings/1791829164649-RareMinds-ISO-Logo.webp',
  '2182, 17th A Main, 5th C Cross, HAL 2nd Stage, Indiranagar',
  'Bengaluru',
  'Karnataka',
  '560008'
where not exists (select 1 from public.company_settings)
on conflict do nothing;
