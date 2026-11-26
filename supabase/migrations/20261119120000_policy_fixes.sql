-- Follow-up to 20261104101400_security_foundation.sql. Run after it.

-- 1. Customers track their order through the backend's customer-scoped client,
--    which embeds the assigned driver. Without this policy RLS hides that row
--    and tracking loses driver details. A security-definer helper is used
--    because a plain subquery over deliveries -> drivers recurses through the
--    existing deliveries/drivers policies.
create or replace function private.customer_can_view_driver(target_driver_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.deliveries dl
    join public.orders o on o.id = dl.order_id
    join public.profiles p on p.id = o.customer_id
    where dl.driver_id = target_driver_id
      and p.auth_user_id = (select auth.uid())
  )
$$;

revoke all on function private.customer_can_view_driver(uuid) from public, anon;
grant execute on function private.customer_can_view_driver(uuid) to authenticated;

drop policy if exists drivers_customer_assigned_read on public.drivers;
create policy drivers_customer_assigned_read on public.drivers
  for select to authenticated
  using (private.customer_can_view_driver(id));

-- 2. In the original policy, `dl.driver_id = driver_id` resolved both sides to
--    deliveries.driver_id (always true), so a driver could record earnings for
--    another driver's delivery. Qualify the outer columns explicitly.
drop policy if exists driver_earnings_valid_insert on public.driver_earnings;
create policy driver_earnings_valid_insert on public.driver_earnings
  for insert to authenticated
  with check (
    driver_earnings.driver_id in (
      select d.id from public.drivers d where d.auth_user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.deliveries dl
      where dl.id = driver_earnings.delivery_id
        and dl.driver_id = driver_earnings.driver_id
        and dl.status = 'delivered'
        and dl.driver_earnings = driver_earnings.amount
    )
  );
