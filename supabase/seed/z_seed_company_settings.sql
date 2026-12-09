-- Restore the approved defaults from the original ee2b10f seed.
-- Seed only an empty table; never replace existing dashboard edits.
insert into public.company_settings (office_address, city, state, pincode, logo_url)
select
  '#143, 10th Cross Road, Binnamangala, Stage 1, Indiranagar',
  'Bengaluru',
  'Karnataka',
  '560038',
  'https://media.rareminds.in/company-settings/1791829164649-RareMinds-ISO-Logo.webp'
where not exists (select 1 from public.company_settings)
on conflict do nothing;
