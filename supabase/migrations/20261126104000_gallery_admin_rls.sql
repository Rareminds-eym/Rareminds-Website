-- ============================================================================
-- Migration: Gallery Admin RLS, Grants & Realtime Publication
-- Description:
--   Allows authenticated Dashboard admins (role IN ('owner', 'admin') in
--   public.user_roles) to manage gallery_sectors, gallery_items,
--   gallery_item_sectors, and append/read gallery_audit_logs.
--   Public (anon) remains strictly read-only on published, cleared items.
-- ============================================================================

-- 1. Helper: check whether current authenticated user is a Dashboard admin
create or replace function public.is_gallery_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

revoke all on function public.is_gallery_admin() from public;
grant execute on function public.is_gallery_admin() to authenticated;

-- 2. Admin RLS policies
drop policy if exists "Admins can manage gallery sectors" on public.gallery_sectors;
create policy "Admins can manage gallery sectors"
  on public.gallery_sectors
  for all
  to authenticated
  using (public.is_gallery_admin())
  with check (public.is_gallery_admin());

drop policy if exists "Admins can manage gallery items" on public.gallery_items;
create policy "Admins can manage gallery items"
  on public.gallery_items
  for all
  to authenticated
  using (public.is_gallery_admin())
  with check (public.is_gallery_admin());

drop policy if exists "Admins can manage gallery placements" on public.gallery_item_sectors;
create policy "Admins can manage gallery placements"
  on public.gallery_item_sectors
  for all
  to authenticated
  using (public.is_gallery_admin())
  with check (public.is_gallery_admin());

drop policy if exists "Admins can read gallery audit logs" on public.gallery_audit_logs;
create policy "Admins can read gallery audit logs"
  on public.gallery_audit_logs
  for select
  to authenticated
  using (public.is_gallery_admin());

drop policy if exists "Admins can insert gallery audit logs" on public.gallery_audit_logs;
create policy "Admins can insert gallery audit logs"
  on public.gallery_audit_logs
  for insert
  to authenticated
  with check (public.is_gallery_admin());

-- 3. Table grants for authenticated (anon keeps read-only & column-level grants)
grant insert, update, delete on table public.gallery_sectors to authenticated;
grant insert, update, delete on table public.gallery_items to authenticated;
grant select, insert, update, delete on table public.gallery_item_sectors to authenticated;
grant select, insert on table public.gallery_audit_logs to authenticated;

-- 4. Enable Realtime replication for gallery tables when publication exists
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.gallery_sectors;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.gallery_items;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.gallery_item_sectors;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
