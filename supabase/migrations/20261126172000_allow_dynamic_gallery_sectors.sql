-- ============================================================================
-- Migration: Allow dynamic gallery sectors created from Dashboard
-- Description:
--   Drops the hardcoded slug and group_name CHECK constraints on
--   public.gallery_sectors so admins can create new sectors from
--   Rareminds-Dashboard, while enforcing valid URL-safe slug formatting.
-- ============================================================================

alter table public.gallery_sectors
  drop constraint if exists gallery_sectors_slug_check;

alter table public.gallery_sectors
  drop constraint if exists gallery_sectors_group_name_check;

alter table public.gallery_sectors
  add constraint gallery_sectors_slug_format_check
    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');

alter table public.gallery_sectors
  add constraint gallery_sectors_group_name_nonempty_check
    check (length(btrim(group_name)) > 0);
