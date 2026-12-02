-- ============================================================================
-- Migration: Restore private column restriction on gallery_item_sectors
-- Description:
--   20261126104000_gallery_admin_rls.sql granted table-level SELECT on
--   gallery_item_sectors to authenticated, overriding the column-level SELECT
--   that excluded clearance_reviewer and clearance_evidence_ref.
--   Revoke table-level SELECT from authenticated and re-grant only the
--   non-private columns so non-admin authenticated users cannot read them.
-- ============================================================================

revoke select on table public.gallery_item_sectors from authenticated;

grant select (
  item_id,
  sector_id,
  topics,
  sort_order,
  is_featured,
  clearance_status,
  clearance_scope,
  clearance_expires_at,
  revoked_at,
  assigned_at,
  updated_at
) on table public.gallery_item_sectors to anon, authenticated;
