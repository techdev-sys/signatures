import { Activity, Bike, Building2, ChevronDown, ClipboardList, Menu, RefreshCw, Search, Store, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  listBranches,
  listDeliveries,
  listOrders,
  type AdminBranch,
  type AdminDelivery,
  type AdminOrder,
  type ListPeriod,
} from '../services/adminApi';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const titleCase = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const shortBranch = (name: string | null) => name?.replace('Signatures ', '') ?? '—';
const when = (value: string | null) => value
  ? new Date(value).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—';

const ACTIVE = new Set(['pending', 'confirmed', 'preparing', 'ready', 'awaiting_driver', 'driver_assigned', 'on_the_way']);

/** Loads on open, refreshes every 30 s while the page is shown. */
function useList<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setData(await load());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load data');
    } finally {
      setLoading(false);
    }
  }, [load]);
  useEffect(() => {
    void run();
    const timer = window.setInterval(() => void run(), 30000);
    return () => window.clearInterval(timer);
  }, [run]);
  return { data, loading, error, reload: run };
}

function Page({ eyebrow, title, intro, onOpenMenu, loading, onRefresh, actions, error, ready, children }: {
  eyebrow: string; title: string; intro: string; onOpenMenu: () => void; loading: boolean; onRefresh: () => void;
  actions?: ReactNode; error: string | null; ready: boolean; children: ReactNode;
}) {
  return (
    <>
      <header className="topbar">
        <button className="mobile-menu" onClick={onOpenMenu}><Menu /></button>
        <div><span className="eyebrow orange">{eyebrow}</span><h1>{title}</h1><p>{intro}</p></div>
        <div className="top-actions">
          {actions}
          <button className="refresh-button" onClick={onRefresh} disabled={loading}><RefreshCw className={loading ? 'spin' : ''} size={18} />Refresh</button>
        </div>
      </header>
      {error ? (
        <section className="error-state"><Activity size={32} /><h2>Unable to load {title.toLowerCase()}</h2><p>{error}</p><button onClick={onRefresh}>Try again</button></section>
      ) : !ready ? (
        <section className="loading-panel">Loading {title.toLowerCase()}...</section>
      ) : (
        <div className="dashboard-content">{children}</div>
      )}
    </>
  );
}

function PeriodToggle({ value, onChange }: { value: ListPeriod; onChange: (value: ListPeriod) => void }) {
  return (
    <div className="period-toggle">
      {(['today', 'week', 'month', 'all'] as const).map((option) => (
        <button key={option} className={value === option ? 'active' : ''} onClick={() => onChange(option)}>
          {option === 'today' ? 'Today' : option === 'week' ? '7 days' : option === 'month' ? '30 days' : 'All time'}
        </button>
      ))}
    </div>
  );
}

function Stat({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <article className="metric-card"><span className="metric-icon black">{icon}</span><div className="metric-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>;
}

function Filters({ search, onSearch, placeholder, children }: { search: string; onSearch: (value: string) => void; placeholder: string; children?: ReactNode }) {
  return (
    <div className="list-filters">
      <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>
      {children}
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return (
    <select className="list-select" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  );
}

/* ---------------- Branches ---------------- */

export function BranchesView({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { data, loading, error, reload } = useList(listBranches);
  const [selected, setSelected] = useState<string | null>(null);
  const open = data?.filter((branch) => branch.isOpen).length ?? 0;

  return (
    <Page eyebrow="BRANCH NETWORK" title="Branches" intro="Every Paramount Signature kitchen, its status and this week's trade." onOpenMenu={onOpenMenu} loading={loading} onRefresh={() => void reload()} error={error} ready={Boolean(data)}>
      {data && (
        <>
          <section className="driver-summary">
            <Stat icon={<Building2 />} label="Branches" value={String(data.length)} detail={`${open} open`} />
            <Stat icon={<ClipboardList />} label="Orders, 7 days" value={String(data.reduce((sum, b) => sum + b.weekOrders, 0))} detail={money.format(data.reduce((sum, b) => sum + b.weekSales, 0))} />
            <Stat icon={<Users />} label="Drivers online" value={String(data.reduce((sum, b) => sum + b.driversOnline, 0))} detail={`${data.reduce((sum, b) => sum + b.drivers, 0)} drivers in total`} />
          </section>
          <section className="panel driver-panel">
            <div className="panel-heading"><div><span className="eyebrow">ALL BRANCHES</span><h2>Kitchens</h2></div><span className="updated">Opening hours and availability are set by each branch manager.</span></div>
            <div className="list-table">
              <div className="list-row branch-cols table-head"><span>Branch</span><span>Status</span><span>Orders, 7 days</span><span>Drivers</span><span>Menu</span><span /></div>
              {data.length === 0 ? <p className="empty-copy">No branches yet.</p> : data.map((branch) => (
                <BranchRow key={branch.id} branch={branch} expanded={selected === branch.id} onToggle={() => setSelected(selected === branch.id ? null : branch.id)} />
              ))}
            </div>
          </section>
        </>
      )}
    </Page>
  );
}

function BranchRow({ branch, expanded, onToggle }: { branch: AdminBranch; expanded: boolean; onToggle: () => void }) {
  const status = !branch.isOpen ? ['Closed', 'status-cancelled'] : branch.acceptingOrders ? ['Taking orders', 'status-completed'] : ['Paused', ''];
  return (
    <>
      <button type="button" className={`list-row branch-cols clickable${expanded ? ' expanded' : ''}`} onClick={onToggle} aria-expanded={expanded}>
        <span className="branch-name"><Store size={17} /><span><strong>{shortBranch(branch.name)}</strong><small>{branch.code}{branch.city ? ` · ${branch.city}` : ''}</small></span></span>
        <span data-label="Status"><span className={`status-chip ${status[1]}`}>{status[0]}</span></span>
        <span data-label="Orders, 7 days"><strong>{branch.weekOrders}</strong> · {money.format(branch.weekSales)}</span>
        <span data-label="Drivers">{branch.driversOnline} online / {branch.drivers}</span>
        <span data-label="Menu">{branch.menuItems} dishes{branch.menuUnavailable ? ` · ${branch.menuUnavailable} off` : ''}</span>
        <span className="row-chevron"><ChevronDown size={17} /></span>
      </button>
      {expanded && (
        <div className="row-detail">
          <dl>
            <div><dt>Address</dt><dd>{branch.address ?? '—'}</dd></div>
            <div><dt>Phone</dt><dd>{branch.phone ?? '—'}</dd></div>
            <div><dt>Email</dt><dd>{branch.email ?? '—'}</dd></div>
            <div><dt>Active orders now</dt><dd>{branch.activeOrders}</dd></div>
            <div><dt>Last changed</dt><dd>{when(branch.updatedAt)}</dd></div>
          </dl>
        </div>
      )}
    </>
  );
}

/* ---------------- Orders ---------------- */

export function OrdersView({ onOpenMenu }: { onOpenMenu: () => void }) {
  const [period, setPeriod] = useState<ListPeriod>('all');
  const load = useCallback(() => listOrders(period), [period]);
  const { data, loading, error, reload } = useList(load);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [branch, setBranch] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);

  const branches = useMemo(() => [...new Set((data ?? []).map((order) => order.branchName))].sort(), [data]);
  const statuses = useMemo(() => [...new Set((data ?? []).map((order) => order.status))].sort(), [data]);
  const rows = (data ?? []).filter((order) => {
    const text = `${order.orderNumber} ${order.customerName} ${order.customerPhone ?? ''}`.toLowerCase();
    return (!search || text.includes(search.trim().toLowerCase()))
      && (status === 'all' || (status === 'active' ? ACTIVE.has(order.status) : order.status === status))
      && (branch === 'all' || order.branchName === branch);
  });
  const sales = rows.filter((o) => o.status !== 'cancelled' && o.status !== 'rejected').reduce((sum, o) => sum + o.total, 0);

  return (
    <Page eyebrow="ALL BRANCHES" title="Orders" intro="Every customer order across the network. Select an order to see what was ordered." onOpenMenu={onOpenMenu} loading={loading} onRefresh={() => void reload()} error={error} ready={Boolean(data)} actions={<PeriodToggle value={period} onChange={setPeriod} />}>
      <section className="driver-summary">
        <Stat icon={<ClipboardList />} label="Orders shown" value={String(rows.length)} detail={`${data?.length ?? 0} in this period`} />
        <Stat icon={<Activity />} label="In progress" value={String(rows.filter((o) => ACTIVE.has(o.status)).length)} detail="Not yet delivered or collected" />
        <Stat icon={<Store />} label="Order value" value={money.format(sales)} detail="Excludes cancelled and rejected" />
      </section>
      <section className="panel driver-panel">
        <Filters search={search} onSearch={setSearch} placeholder="Search order number, customer or phone">
          <Select label="Status" value={status} onChange={setStatus} options={[['all', 'All statuses'], ['active', 'In progress'], ...statuses.map((s): [string, string] => [s, titleCase(s)])]} />
          <Select label="Branch" value={branch} onChange={setBranch} options={[['all', 'All branches'], ...branches.map((b): [string, string] => [b, shortBranch(b)])]} />
        </Filters>
        <div className="list-table">
          <div className="list-row order-cols table-head"><span>Order</span><span>Branch</span><span>Status</span><span>Type</span><span>Total</span><span /></div>
          {rows.length === 0 ? <p className="empty-copy">No orders match.</p> : rows.map((order) => (
            <OrderRow key={order.id} order={order} expanded={selected === order.id} onToggle={() => setSelected(selected === order.id ? null : order.id)} />
          ))}
        </div>
      </section>
    </Page>
  );
}

function OrderRow({ order, expanded, onToggle }: { order: AdminOrder; expanded: boolean; onToggle: () => void }) {
  return (
    <>
      <button type="button" className={`list-row order-cols clickable${expanded ? ' expanded' : ''}`} onClick={onToggle} aria-expanded={expanded}>
        <span className="branch-name"><span><strong>{order.orderNumber}</strong><small>{order.customerName} · {when(order.createdAt)}</small></span></span>
        <span data-label="Branch">{shortBranch(order.branchName)}</span>
        <span data-label="Status"><span className={`status-chip status-${order.status}`}>{titleCase(order.status)}</span></span>
        <span data-label="Type">{titleCase(order.type)}</span>
        <span data-label="Total" className="money">{money.format(order.total)}</span>
        <span className="row-chevron"><ChevronDown size={17} /></span>
      </button>
      {expanded && (
        <div className="row-detail">
          <div className="detail-items">
            {order.items.length === 0 ? <p className="empty-copy">No items recorded.</p> : order.items.map((item) => (
              <div key={item.id}><span>{item.quantity} × {item.name}{item.variant && item.variant !== 'Standard' ? ` (${item.variant})` : ''}</span><strong>{money.format(item.totalPrice)}</strong></div>
            ))}
            <div className="detail-sum"><span>Subtotal</span><span>{money.format(order.subtotal)}</span></div>
            {order.deliveryFee > 0 && <div className="detail-sum"><span>Delivery</span><span>{money.format(order.deliveryFee)}</span></div>}
            <div className="detail-sum total"><span>Total</span><strong>{money.format(order.total)}</strong></div>
          </div>
          <dl>
            <div><dt>Customer</dt><dd>{order.customerName}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</dd></div>
            {order.deliveryAddress && <div><dt>Deliver to</dt><dd>{order.deliveryAddress}</dd></div>}
            <div><dt>Payment</dt><dd>{titleCase(order.paymentMethod ?? 'unknown')} · {titleCase(order.paymentStatus)}</dd></div>
            {order.notes && <div><dt>Notes</dt><dd>{order.notes}</dd></div>}
            <div><dt>Last update</dt><dd>{when(order.updatedAt)}</dd></div>
          </dl>
        </div>
      )}
    </>
  );
}

/* ---------------- Deliveries ---------------- */

export function DeliveriesView({ onOpenMenu }: { onOpenMenu: () => void }) {
  const [period, setPeriod] = useState<ListPeriod>('all');
  const load = useCallback(() => listDeliveries(period), [period]);
  const { data, loading, error, reload } = useList(load);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);

  const statuses = useMemo(() => [...new Set((data ?? []).map((d) => d.status))].sort(), [data]);
  const rows = (data ?? []).filter((delivery) => {
    const text = `${delivery.orderNumber ?? ''} ${delivery.customerName ?? ''} ${delivery.driverName ?? ''} ${delivery.deliveryAddress ?? ''}`.toLowerCase();
    return (!search || text.includes(search.trim().toLowerCase()))
      && (status === 'all' || (status === 'active' ? delivery.status !== 'delivered' && delivery.status !== 'cancelled' : delivery.status === status));
  });
  const done = rows.filter((d) => d.deliveredAt && d.acceptedAt);
  const avgMinutes = done.length
    ? Math.round(done.reduce((sum, d) => sum + (new Date(d.deliveredAt!).getTime() - new Date(d.acceptedAt!).getTime()), 0) / done.length / 60000)
    : null;

  return (
    <Page eyebrow="DISPATCH" title="Deliveries" intro="Delivery jobs, the driver on each one and how long they took." onOpenMenu={onOpenMenu} loading={loading} onRefresh={() => void reload()} error={error} ready={Boolean(data)} actions={<PeriodToggle value={period} onChange={setPeriod} />}>
      <section className="driver-summary">
        <Stat icon={<Bike />} label="Deliveries shown" value={String(rows.length)} detail={`${data?.length ?? 0} in this period`} />
        <Stat icon={<Activity />} label="Out now" value={String(rows.filter((d) => d.status !== 'delivered' && d.status !== 'cancelled').length)} detail="Waiting, assigned or on the way" />
        <Stat icon={<Users />} label="Average time" value={avgMinutes === null ? '—' : `${avgMinutes} min`} detail="From driver accepting to delivered" />
      </section>
      <section className="panel driver-panel">
        <Filters search={search} onSearch={setSearch} placeholder="Search order, customer, driver or address">
          <Select label="Status" value={status} onChange={setStatus} options={[['all', 'All statuses'], ['active', 'Not delivered yet'], ...statuses.map((s): [string, string] => [s, titleCase(s)])]} />
        </Filters>
        <div className="list-table">
          <div className="list-row order-cols table-head"><span>Order</span><span>Driver</span><span>Status</span><span>Distance</span><span>Requested</span><span /></div>
          {rows.length === 0 ? <p className="empty-copy">No deliveries match.</p> : rows.map((delivery) => (
            <DeliveryRow key={delivery.id} delivery={delivery} expanded={selected === delivery.id} onToggle={() => setSelected(selected === delivery.id ? null : delivery.id)} />
          ))}
        </div>
      </section>
    </Page>
  );
}

function DeliveryRow({ delivery, expanded, onToggle }: { delivery: AdminDelivery; expanded: boolean; onToggle: () => void }) {
  const steps: [string, string | null][] = [
    ['Requested', delivery.requestedAt ?? delivery.createdAt], ['Driver accepted', delivery.acceptedAt], ['At the kitchen', delivery.arrivedAt],
    ['Picked up', delivery.pickedUpAt], ['Delivered', delivery.deliveredAt],
  ];
  return (
    <>
      <button type="button" className={`list-row order-cols clickable${expanded ? ' expanded' : ''}`} onClick={onToggle} aria-expanded={expanded}>
        <span className="branch-name"><span><strong>{delivery.orderNumber ?? 'Order'}</strong><small>{shortBranch(delivery.branchName)} · {delivery.customerName ?? '—'}</small></span></span>
        <span data-label="Driver">{delivery.driverName ?? <em className="muted">Unassigned</em>}</span>
        <span data-label="Status"><span className={`status-chip status-${delivery.status}`}>{titleCase(delivery.status)}</span></span>
        <span data-label="Distance">{delivery.distanceKm === null ? '—' : `${delivery.distanceKm.toFixed(1)} km`}</span>
        <span data-label="Requested">{when(delivery.requestedAt ?? delivery.createdAt)}</span>
        <span className="row-chevron"><ChevronDown size={17} /></span>
      </button>
      {expanded && (
        <div className="row-detail">
          <ol className="detail-steps">
            {steps.map(([label, at]) => <li key={label} className={at ? 'done' : ''}><span>{label}</span><span>{when(at)}</span></li>)}
          </ol>
          <dl>
            <div><dt>Deliver to</dt><dd>{delivery.deliveryAddress ?? '—'}</dd></div>
            <div><dt>Customer</dt><dd>{delivery.customerName ?? '—'}{delivery.customerPhone ? ` · ${delivery.customerPhone}` : ''}</dd></div>
            <div><dt>Driver</dt><dd>{delivery.driverName ? `${delivery.driverName} (${delivery.driverCode})${delivery.driverPhone ? ` · ${delivery.driverPhone}` : ''}` : 'Not yet assigned'}</dd></div>
            <div><dt>Order total</dt><dd>{delivery.orderTotal === null ? '—' : money.format(delivery.orderTotal)}</dd></div>
            <div><dt>Driver earnings</dt><dd>{delivery.driverEarnings === null ? '—' : money.format(delivery.driverEarnings)}</dd></div>
            {delivery.estimatedMinutes !== null && <div><dt>Estimate</dt><dd>{delivery.estimatedMinutes} min</dd></div>}
          </dl>
        </div>
      )}
    </>
  );
}
