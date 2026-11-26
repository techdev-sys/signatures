create schema if not exists private;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_role text not null,
  branch_id uuid references public.branches(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  result text not null default 'success',
  request_id text,
  ip_address inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_result_check check (result in ('success', 'failure'))
);

create index if not exists profiles_auth_user_id_idx on public.profiles(auth_user_id);
create index if not exists orders_customer_id_created_at_idx on public.orders(customer_id, created_at desc);
create index if not exists orders_branch_id_created_at_idx on public.orders(branch_id, created_at desc);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists menu_items_branch_id_available_idx on public.menu_items(branch_id, is_available);
create index if not exists menu_categories_branch_id_idx on public.menu_categories(branch_id);
create index if not exists menu_item_variants_menu_item_id_idx on public.menu_item_variants(menu_item_id);
create index if not exists drivers_auth_user_id_idx on public.drivers(auth_user_id);
create index if not exists drivers_branch_id_status_idx on public.drivers(branch_id, status);
create index if not exists deliveries_order_id_idx on public.deliveries(order_id);
create index if not exists deliveries_driver_id_status_idx on public.deliveries(driver_id, status);
create index if not exists driver_earnings_driver_id_created_at_idx on public.driver_earnings(driver_id, created_at desc);
create index if not exists audit_logs_branch_created_at_idx on public.audit_logs(branch_id, created_at desc);
create index if not exists audit_logs_actor_created_at_idx on public.audit_logs(actor_user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.branches enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_variants enable row level security;
alter table public.drivers enable row level security;
alter table public.deliveries enable row level security;
alter table public.driver_earnings enable row level security;
alter table public.audit_logs enable row level security;

revoke all on public.profiles, public.branches, public.orders,
  public.order_items, public.menu_categories, public.menu_items,
  public.menu_item_variants, public.drivers, public.deliveries,
  public.driver_earnings, public.audit_logs from anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select on public.branches to anon, authenticated;
grant update (is_open, accepting_orders, updated_at) on public.branches to authenticated;
grant select, insert, update on public.orders to authenticated;
grant select, insert on public.order_items to authenticated;
grant select on public.menu_categories, public.menu_item_variants to anon, authenticated;
grant select on public.menu_items to anon, authenticated;
grant insert, update on public.menu_items to authenticated;
grant select on public.drivers to authenticated;
grant update (is_online, status, updated_at) on public.drivers to authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
grant select, insert on public.driver_earnings to authenticated;
grant select on public.audit_logs to authenticated;

-- Security-definer lookup helpers avoid exposing all branch orders to a
-- driver and avoid recursive RLS policy evaluation across orders/deliveries.
create or replace function private.current_driver_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id
  from public.drivers d
  where d.auth_user_id = (select auth.uid())
  limit 1
$$;

create or replace function private.current_driver_branch_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.branch_id
  from public.drivers d
  where d.auth_user_id = (select auth.uid())
  limit 1
$$;

create or replace function private.driver_can_view_order(target_order_id uuid)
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
    where dl.order_id = target_order_id
      and o.branch_id = private.current_driver_branch_id()
      and (
        dl.driver_id = private.current_driver_id()
        or (dl.driver_id is null and dl.status = 'awaiting_driver')
      )
  )
$$;

create or replace function private.driver_owns_order(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.deliveries dl
    where dl.order_id = target_order_id
      and dl.driver_id = private.current_driver_id()
  )
$$;

revoke all on function private.current_driver_id() from public, anon;
revoke all on function private.current_driver_branch_id() from public, anon;
revoke all on function private.driver_can_view_order(uuid) from public, anon;
revoke all on function private.driver_owns_order(uuid) from public, anon;
grant execute on function private.current_driver_id() to authenticated;
grant execute on function private.current_driver_branch_id() to authenticated;
grant execute on function private.driver_can_view_order(uuid) to authenticated;
grant execute on function private.driver_owns_order(uuid) to authenticated;

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all to authenticated
  using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);

drop policy if exists branches_public_read on public.branches;
create policy branches_public_read on public.branches
  for select to anon, authenticated using (true);

drop policy if exists branches_manager_update on public.branches;
create policy branches_manager_update on public.branches
  for update to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'branch_manager'
    and id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  )
  with check (
    (select auth.jwt()->'app_metadata'->>'role') = 'branch_manager'
    and id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  );

drop policy if exists orders_customer_access on public.orders;
create policy orders_customer_access on public.orders
  for select to authenticated
  using (
    customer_id in (
      select p.id from public.profiles p
      where p.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists orders_customer_insert on public.orders;
create policy orders_customer_insert on public.orders
  for insert to authenticated
  with check (
    customer_id in (
      select p.id from public.profiles p
      where p.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists orders_staff_branch_access on public.orders;
create policy orders_staff_branch_access on public.orders
  for select to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  );

drop policy if exists orders_staff_branch_update on public.orders;
create policy orders_staff_branch_update on public.orders
  for update to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  )
  with check (
    (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  );

drop policy if exists orders_driver_branch_access on public.orders;
create policy orders_driver_branch_access on public.orders
  for select to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'driver'
    and private.driver_can_view_order(id)
  );

drop policy if exists orders_driver_update on public.orders;
create policy orders_driver_update on public.orders
  for update to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'driver'
    and private.driver_owns_order(id)
  )
  with check (
    (select auth.jwt()->'app_metadata'->>'role') = 'driver'
    and private.driver_owns_order(id)
  );

drop policy if exists order_items_visible_order on public.order_items;
create policy order_items_visible_order on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

drop policy if exists order_items_customer_insert on public.order_items;
create policy order_items_customer_insert on public.order_items
  for insert to authenticated
  with check (exists (
    select 1 from public.orders o
    join public.profiles p on p.id = o.customer_id
    where o.id = order_id and p.auth_user_id = (select auth.uid())
  ));

drop policy if exists menu_categories_read on public.menu_categories;
create policy menu_categories_read on public.menu_categories
  for select to anon, authenticated using (is_active = true);

drop policy if exists menu_items_public_read on public.menu_items;
create policy menu_items_public_read on public.menu_items
  for select to anon, authenticated
  using (
    is_available = true
    or (
      (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
      and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
    )
  );

drop policy if exists menu_items_manager_write on public.menu_items;
create policy menu_items_manager_write on public.menu_items
  for all to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'branch_manager'
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  )
  with check (
    (select auth.jwt()->'app_metadata'->>'role') = 'branch_manager'
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  );

drop policy if exists menu_item_variants_read on public.menu_item_variants;
create policy menu_item_variants_read on public.menu_item_variants
  for select to anon, authenticated
  using (exists (select 1 from public.menu_items m where m.id = menu_item_id));

drop policy if exists drivers_own_read on public.drivers;
create policy drivers_own_read on public.drivers
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

drop policy if exists drivers_own_update on public.drivers;
create policy drivers_own_update on public.drivers
  for update to authenticated
  using (auth_user_id = (select auth.uid()))
  with check (auth_user_id = (select auth.uid()));

drop policy if exists drivers_staff_branch_read on public.drivers;
create policy drivers_staff_branch_read on public.drivers
  for select to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
    and branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
  );

drop policy if exists deliveries_customer_read on public.deliveries;
create policy deliveries_customer_read on public.deliveries
  for select to authenticated
  using (exists (
    select 1 from public.orders o
    join public.profiles p on p.id = o.customer_id
    where o.id = order_id and p.auth_user_id = (select auth.uid())
  ));

drop policy if exists deliveries_staff_branch_access on public.deliveries;
create policy deliveries_staff_branch_access on public.deliveries
  for all to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
      and (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
  ))
  with check (exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.branch_id = ((select auth.jwt()->'app_metadata'->>'branch_id')::uuid)
      and (select auth.jwt()->'app_metadata'->>'role') in ('branch_staff', 'branch_manager')
  ));

drop policy if exists deliveries_driver_access on public.deliveries;
create policy deliveries_driver_access on public.deliveries
  for select to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'driver'
    and (
      driver_id in (select d.id from public.drivers d where d.auth_user_id = (select auth.uid()))
      or (
        driver_id is null
        and status = 'awaiting_driver'
        and exists (
          select 1 from public.orders o
          where o.id = order_id
            and o.branch_id = private.current_driver_branch_id()
        )
      )
    )
  );

drop policy if exists deliveries_driver_update on public.deliveries;
create policy deliveries_driver_update on public.deliveries
  for update to authenticated
  using (
    (select auth.jwt()->'app_metadata'->>'role') = 'driver'
    and (
      driver_id in (select d.id from public.drivers d where d.auth_user_id = (select auth.uid()))
      or (
        driver_id is null
        and status = 'awaiting_driver'
        and exists (
          select 1 from public.orders o
          where o.id = order_id
            and o.branch_id = private.current_driver_branch_id()
        )
      )
    )
  )
  with check (
    driver_id in (select d.id from public.drivers d where d.auth_user_id = (select auth.uid()))
  );

drop policy if exists driver_earnings_own_read on public.driver_earnings;
create policy driver_earnings_own_read on public.driver_earnings
  for select to authenticated
  using (driver_id in (
    select d.id from public.drivers d where d.auth_user_id = (select auth.uid())
  ));

drop policy if exists driver_earnings_valid_insert on public.driver_earnings;
create policy driver_earnings_valid_insert on public.driver_earnings
  for insert to authenticated
  with check (
    driver_id in (select d.id from public.drivers d where d.auth_user_id = (select auth.uid()))
    and exists (
      select 1 from public.deliveries dl
      where dl.id = delivery_id
        and dl.driver_id = driver_id
        and dl.status = 'delivered'
        and dl.driver_earnings = amount
    )
  );

drop policy if exists audit_logs_admin_read on public.audit_logs;
create policy audit_logs_admin_read on public.audit_logs
  for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') in ('owner', 'admin'));

create or replace function private.enforce_order_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare actor_role text := coalesce((select auth.jwt()->'app_metadata'->>'role'), 'service_role');
begin
  if new.status = old.status then return new; end if;
  if actor_role in ('service_role', 'owner', 'admin') then return new; end if;

  if actor_role in ('branch_staff', 'branch_manager') and (
    (old.status = 'confirmed' and new.status in ('preparing', 'cancelled', 'rejected'))
    or (old.status = 'preparing' and new.status in ('ready', 'cancelled'))
    or (old.status = 'ready' and new.status = 'awaiting_driver' and old.order_type = 'delivery')
    or (old.status = 'ready' and new.status = 'completed' and old.order_type = 'pickup')
  ) then return new; end if;

  if actor_role = 'driver' and (
    (old.status = 'awaiting_driver' and new.status = 'driver_assigned')
    or (old.status = 'driver_assigned' and new.status = 'on_the_way')
    or (old.status = 'on_the_way' and new.status = 'delivered')
  ) then return new; end if;

  raise exception 'invalid order status transition from % to % for role %', old.status, new.status, actor_role;
end;
$$;

create or replace function private.enforce_delivery_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare actor_role text := coalesce((select auth.jwt()->'app_metadata'->>'role'), 'service_role');
begin
  if new.status = old.status then return new; end if;
  if actor_role in ('service_role', 'owner', 'admin') then return new; end if;

  if actor_role = 'driver' and (
    (old.status = 'awaiting_driver' and new.status = 'heading_to_restaurant')
    or (old.status = 'heading_to_restaurant' and new.status = 'arrived_at_restaurant')
    or (old.status = 'arrived_at_restaurant' and new.status = 'picked_up')
    or (old.status = 'picked_up' and new.status = 'on_the_way')
    or (old.status = 'on_the_way' and new.status = 'delivered')
  ) then return new; end if;

  raise exception 'invalid delivery status transition from % to % for role %', old.status, new.status, actor_role;
end;
$$;

revoke all on function private.enforce_order_status_transition() from public, anon, authenticated;
revoke all on function private.enforce_delivery_status_transition() from public, anon, authenticated;

drop trigger if exists orders_status_transition_guard on public.orders;
create trigger orders_status_transition_guard
before update of status on public.orders
for each row execute function private.enforce_order_status_transition();

drop trigger if exists deliveries_status_transition_guard on public.deliveries;
create trigger deliveries_status_transition_guard
before update of status on public.deliveries
for each row execute function private.enforce_delivery_status_transition();
