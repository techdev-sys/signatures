import {
  Activity,
  ArrowUpRight,
  Bike,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';

import {
  createDriverAccount,
  getOverview,
  listDrivers,
  restoreAdmin,
  signIn,
  signOut,
  type AdminDriver,
  type AdminOverview,
  type AdminUser,
} from './services/adminApi';
import { BranchesView, DeliveriesView, OrdersView } from './views/ListViews';

type View = 'overview' | 'branches' | 'orders' | 'deliveries' | 'drivers';

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

function titleCase(value: string) {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function timeAgo(value: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60000),
  );
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(value).toLocaleDateString();
}

function App() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    void restoreAdmin()
      .then(setAdmin)
      .finally(() => setRestoring(false));
  }, []);

  if (restoring) {
    return <div className="loading-screen">Loading Signatures Admin...</div>;
  }

  if (!admin) {
    return <LoginScreen onSignedIn={setAdmin} />;
  }

  return (
    <Dashboard
      admin={admin}
      onSignedOut={() => setAdmin(null)}
    />
  );
}

function LoginScreen({
  onSignedIn,
}: {
  onSignedIn: (admin: AdminUser) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      onSignedIn(await signIn(email, password));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not sign in',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-story">
        <div className="brand-lockup light">
          <span className="brand-mark"><Store size={22} /></span>
          <div><strong>Paramount</strong><small>SIGNATURE · OWNER CONSOLE</small></div>
        </div>
        <div className="story-copy">
          <span className="eyebrow">One business. One clear view.</span>
          <h1>Run every branch with confidence.</h1>
          <p>Orders, delivery operations, drivers and branch performance—together in real time.</p>
        </div>
        <div className="story-stat">
          <TrendingUp size={24} />
          <div><strong>4 branches</strong><span>Connected across Signatures</span></div>
        </div>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={(event) => void submit(event)}>
          <div className="shield"><ShieldCheck size={26} /></div>
          <span className="eyebrow orange">SECURE MANAGEMENT ACCESS</span>
          <h2>Welcome back</h2>
          <p>Use an owner or administrator account.</p>
          <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <div className="form-error">{error}</div>}
          <button className="primary-button" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Open dashboard'}
            <ArrowUpRight size={18} />
          </button>
        </form>
      </section>
    </main>
  );
}

function Dashboard({
  admin,
  onSignedOut,
}: {
  admin: AdminUser;
  onSignedOut: () => void;
}) {
  const [period, setPeriod] = useState<'today' | 'week'>('today');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<View>('overview');

  const openView = (next: View) => {
    setView(next);
    setMenuOpen(false);
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setOverview(await getOverview(period));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not load the dashboard',
      );
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    if (view !== 'overview') return;
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
  }, [load, view]);

  const logout = async () => {
    await signOut();
    onSignedOut();
  };

  return (
    <div className="admin-shell">
      <aside className={menuOpen ? 'sidebar open' : 'sidebar'}>
        <button className="mobile-close" onClick={() => setMenuOpen(false)}><X /></button>
        <div className="brand-lockup">
          <span className="brand-mark"><Store size={21} /></span>
          <div><strong>Paramount</strong><small>SIGNATURE · ADMIN</small></div>
        </div>
        <nav>
          <button type="button" className={view === 'overview' ? 'active' : ''} onClick={() => openView('overview')}><LayoutDashboard size={19} />Overview</button>
          <button type="button" className={view === 'branches' ? 'active' : ''} onClick={() => openView('branches')}><Building2 size={19} />Branches{overview ? <span>{overview.branchPerformance.length}</span> : null}</button>
          <button type="button" className={view === 'orders' ? 'active' : ''} onClick={() => openView('orders')}><ClipboardList size={19} />Orders</button>
          <button type="button" className={view === 'deliveries' ? 'active' : ''} onClick={() => openView('deliveries')}><Bike size={19} />Deliveries</button>
          <button type="button" className={view === 'drivers' ? 'active' : ''} onClick={() => openView('drivers')}><Users size={19} />Drivers</button>
        </nav>
        <div className="sidebar-foot">
          <div className="admin-avatar">{admin.fullName.slice(0, 2).toUpperCase()}</div>
          <div><strong>{admin.fullName}</strong><span>{titleCase(admin.role)}</span></div>
          <button onClick={() => void logout()} aria-label="Sign out"><LogOut size={18} /></button>
        </div>
      </aside>

      {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} />}

      <main className="dashboard-main">
        {view === 'drivers' ? (
          <DriversView onOpenMenu={() => setMenuOpen(true)} />
        ) : view === 'branches' ? (
          <BranchesView onOpenMenu={() => setMenuOpen(true)} />
        ) : view === 'orders' ? (
          <OrdersView onOpenMenu={() => setMenuOpen(true)} />
        ) : view === 'deliveries' ? (
          <DeliveriesView onOpenMenu={() => setMenuOpen(true)} />
        ) : (
        <>
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(true)}><Menu /></button>
          <div><span className="eyebrow orange">BUSINESS OVERVIEW</span><h1>Good day, {admin.fullName.split(' ')[0]}</h1><p>Here is what is happening across Paramount Signature.</p></div>
          <div className="top-actions">
            <div className="period-toggle">
              <button className={period === 'today' ? 'active' : ''} onClick={() => setPeriod('today')}>Today</button>
              <button className={period === 'week' ? 'active' : ''} onClick={() => setPeriod('week')}>7 days</button>
            </div>
            <button className="refresh-button" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? 'spin' : ''} size={18} />Refresh</button>
          </div>
        </header>

        {error ? (
          <section className="error-state"><Activity size={32} /><h2>Unable to load business data</h2><p>{error}</p><button onClick={() => void load()}>Try again</button></section>
        ) : !overview ? (
          <section className="loading-panel">Loading live business data...</section>
        ) : (
          <OverviewContent overview={overview} onOpen={openView} />
        )}
        </>
        )}
      </main>
    </div>
  );
}

function OverviewContent({ overview, onOpen }: { overview: AdminOverview; onOpen: (view: View) => void }) {
  const metrics = overview.metrics;
  const statusEntries = Object.entries(overview.statusCounts);
  const maxStatus = Math.max(1, ...statusEntries.map(([, count]) => count));

  return (
    <div className="dashboard-content">
      <section className="metric-grid">
        <MetricCard icon={<CircleDollarSign />} label="Gross order value" value={money.format(metrics.grossSales)} tone="orange" detail={`${metrics.totalOrders} orders`} />
        <MetricCard icon={<ShoppingBag />} label="Active orders" value={String(metrics.activeOrders)} tone="black" detail={`${metrics.completedOrders} completed`} />
        <MetricCard icon={<Bike />} label="Active deliveries" value={String(metrics.activeDeliveries)} tone="green" detail="Across all branches" />
        <MetricCard icon={<Users />} label="Drivers online" value={String(metrics.driversOnline)} tone="blue" detail={`${metrics.driversAvailable} available`} />
      </section>

      <section className="content-grid">
        <article className="panel branch-panel">
          <div className="panel-heading"><div><span className="eyebrow">BRANCH NETWORK</span><h2>Branch performance</h2></div><button type="button" onClick={() => onOpen('branches')}>View all <ChevronRight size={16} /></button></div>
          <div className="branch-table">
            <div className="table-row table-head"><span>Branch</span><span>Orders</span><span>Active</span><span>Drivers</span><span>Order value</span></div>
            {overview.branchPerformance.map((branch) => (
              <div className="table-row" key={branch.id}>
                <span className="branch-name"><i className="status-dot" /><span><strong>{branch.name.replace('Signatures ', '')}</strong><small>{branch.city ?? branch.code}</small></span></span>
                <span data-label="Orders"><strong>{branch.orders}</strong></span>
                <span data-label="Active">{branch.activeOrders}</span>
                <span data-label="Drivers">{branch.driversOnline}</span>
                <span data-label="Order value" className="money">{money.format(branch.grossSales)}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel pipeline-panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE FLOW</span><h2>Order pipeline</h2></div><span className="live-pill"><i />Live</span></div>
          <div className="pipeline-list">
            {statusEntries.length === 0 ? <p className="empty-copy">No orders in this period.</p> : statusEntries.map(([status, count]) => (
              <div className="pipeline-row" key={status}>
                <div><span>{titleCase(status)}</span><strong>{count}</strong></div>
                <div className="bar-track"><i style={{ width: `${(count / maxStatus) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="average-order"><span>Average order value</span><strong>{money.format(metrics.averageOrderValue)}</strong></div>
        </article>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading"><div><span className="eyebrow">LATEST ACTIVITY</span><h2>Recent orders</h2></div><span className="updated"><button type="button" className="link-button" onClick={() => onOpen('orders')}>All orders</button> · Updated {new Date(overview.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
        <div className="orders-list">
          {overview.recentOrders.length === 0 ? <p className="empty-copy">No orders in this period.</p> : overview.recentOrders.map((order) => (
            <div className="order-row" key={order.id}>
              <div className="order-icon"><CheckCircle2 size={18} /></div>
              <div className="order-main"><strong>{order.orderNumber}</strong><span>{order.customerName} · {order.branchName.replace('Signatures ', '')}</span></div>
              <span className={`status-chip status-${order.status}`}>{titleCase(order.status)}</span>
              <span className="order-type">{titleCase(order.type)}</span>
              <div className="order-value"><strong>{money.format(order.total)}</strong><span>{timeAgo(order.createdAt)}</span></div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function DriversView({ onOpenMenu }: { onOpenMenu: () => void }) {
  const [drivers, setDrivers] = useState<AdminDriver[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminDriver | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setDrivers(await listDrivers());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load drivers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const withLogin = drivers?.filter((driver) => driver.hasAccount).length ?? 0;
  const needLogin = (drivers?.length ?? 0) - withLogin;

  return (
    <>
      <header className="topbar">
        <button className="mobile-menu" onClick={onOpenMenu}><Menu /></button>
        <div><span className="eyebrow orange">DRIVER ACCESS</span><h1>Drivers</h1><p>Give drivers a login for the Paramount driver app.</p></div>
        <div className="top-actions">
          <button className="refresh-button" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? 'spin' : ''} size={18} />Refresh</button>
        </div>
      </header>

      {error ? (
        <section className="error-state"><Activity size={32} /><h2>Unable to load drivers</h2><p>{error}</p><button onClick={() => void load()}>Try again</button></section>
      ) : !drivers ? (
        <section className="loading-panel">Loading drivers...</section>
      ) : (
        <div className="dashboard-content">
          {notice && (
            <div className="notice"><CheckCircle2 size={18} /><span>{notice}</span><button onClick={() => setNotice(null)} aria-label="Dismiss"><X size={16} /></button></div>
          )}

          <section className="driver-summary">
            <MetricCard icon={<Users />} label="Drivers" value={String(drivers.length)} tone="black" detail="Across all branches" />
            <MetricCard icon={<UserCheck />} label="With a login" value={String(withLogin)} tone="green" detail="Can sign in to the driver app" />
            <MetricCard icon={<KeyRound />} label="Need a login" value={String(needLogin)} tone="orange" detail="Cannot sign in yet" />
          </section>

          <section className="panel driver-panel">
            <div className="panel-heading"><div><span className="eyebrow">FLEET</span><h2>All drivers</h2></div></div>
            <div className="driver-table">
              <div className="driver-row table-head"><span>Driver</span><span>Branch</span><span>Status</span><span>Login</span><span /></div>
              {drivers.length === 0 ? <p className="empty-copy">No drivers have been added yet.</p> : drivers.map((driver) => (
                <div className="driver-row" key={driver.id}>
                  <span className="branch-name"><span><strong>{driver.fullName}</strong><small>{driver.driverCode}{driver.vehicleType ? ` · ${titleCase(driver.vehicleType)}` : ''}</small></span></span>
                  <span data-label="Branch">{driver.branchName?.replace('Signatures ', '') ?? 'Unassigned'}</span>
                  <span data-label="Status"><span className={driver.isOnline ? 'presence online' : 'presence'}><i />{driver.isOnline ? titleCase(driver.status) : 'Offline'}</span></span>
                  <span data-label="Login">
                    {driver.hasAccount
                      ? <span className="status-chip status-completed" title={driver.email ?? undefined}>Active</span>
                      : <span className="status-chip">No login</span>}
                  </span>
                  <span className="row-action">
                    {!driver.hasAccount && (
                      <button className="small-button" onClick={() => setSelected(driver)}><KeyRound size={15} />Create login</button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {selected && (
        <CreateDriverLoginDialog
          driver={selected}
          onClose={() => setSelected(null)}
          onCreated={(created) => {
            setSelected(null);
            setNotice(`Login created for ${created.fullName}. Share ${created.email} and the password with them so they can sign in to the driver app.`);
            void load();
          }}
        />
      )}
    </>
  );
}

function CreateDriverLoginDialog({
  driver,
  onClose,
  onCreated,
}: {
  driver: AdminDriver;
  onClose: () => void;
  onCreated: (created: { fullName: string; email: string }) => void;
}) {
  const [email, setEmail] = useState(driver.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createDriverAccount({ driverCode: driver.driverCode, email: email.trim(), password });
      onCreated({ fullName: created.fullName, email: created.email });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the login');
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onClose(); }}>
      <form className="login-card modal-card" role="dialog" aria-modal="true" aria-labelledby="driver-login-title" onSubmit={(event) => void submit(event)}>
        <button type="button" className="modal-close" onClick={onClose} disabled={submitting} aria-label="Close"><X size={18} /></button>
        <div className="shield"><KeyRound size={24} /></div>
        <span className="eyebrow orange">DRIVER APP LOGIN</span>
        <h2 id="driver-login-title">{driver.fullName}</h2>
        <p>{driver.driverCode} · {driver.branchName ?? 'No branch'}</p>
        <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" required autoFocus /></label>
        <label>
          Password
          <span className="password-field">
            <input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
            <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </label>
        <label>Confirm password<input type={showPassword ? 'text' : 'password'} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required /></label>
        <small className="field-hint">At least 8 characters. The driver uses this email and password in the driver app.</small>
        {error && <div className="form-error">{error}</div>}
        <button className="primary-button" disabled={submitting}>
          {submitting ? 'Creating login...' : 'Create login'}
        </button>
      </form>
    </div>
  );
}

function MetricCard({ icon, label, value, tone, detail }: { icon: React.ReactNode; label: string; value: string; tone: string; detail: string }) {
  return <article className="metric-card"><span className={`metric-icon ${tone}`}>{icon}</span><div className="metric-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div><ArrowUpRight className="metric-arrow" size={17} /></article>;
}

export default App;
