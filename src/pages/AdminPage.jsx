import 'admin-lte/dist/css/adminlte.min.css';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  adminCreateEvent,
  adminGetDashboard,
  adminGetRsvps,
  adminUpdateEvent,
} from '../lib/api';
import { buildPublicEventUrl, formatEventSchedule } from '../lib/calendar';
import GoogleSignInButton from '../components/GoogleSignInButton';
import Icon from '../components/Icon';

const CreateEventModal = lazy(() => import('../components/CreateEventModal'));
const AttendeeListModal = lazy(() => import('../components/AttendeeListModal'));
const AnalyticsCharts = lazy(() => import('../components/AnalyticsCharts'));
const AdminManagementPanel = lazy(() => import('../components/AdminManagementPanel'));
const UserParticipationPanel = lazy(() => import('../components/UserParticipationPanel'));
const SpeakersPanel = lazy(() => import('../components/SpeakersPanel'));
const ProductsListPanel = lazy(() => import('../components/ProductsListPanel'));
const TopicVotingPanel = lazy(() => import('../components/TopicVotingPanel'));
const EventQrModal = lazy(() => import('../components/EventQrModal'));
const ApiGuidePanel = lazy(() => import('../components/ApiGuidePanel'));

const SESSION_KEY = 'rsvp_admin_token';
const ADMIN_DASHBOARD_CACHE_KEY = 'rsvp_admin_dashboard_v1';

function buildFallbackAnalytics(events) {
  let totalGoing = 0;
  let totalMaybe = 0;
  let totalNotGoing = 0;
  let totalRsvps = 0;
  const eventBreakdown = events.map((ev) => {
    const g = ev.counts?.going || 0;
    const m = ev.counts?.maybe || 0;
    const ng = ev.counts?.notGoing || 0;
    const t = ev.counts?.total || 0;
    totalGoing += g;
    totalMaybe += m;
    totalNotGoing += ng;
    totalRsvps += t;
    return {
      event_id: ev.event_id,
      event_name: ev.event_name,
      status: ev.status,
      going: g,
      maybe: m,
      notGoing: ng,
      total: t,
      max_capacity: ev.max_capacity || 0,
    };
  });

  return {
    summary: {
      totalEvents: events.length,
      activeEvents: events.filter((e) => e.status === 'ACTIVE').length,
      totalRsvps,
      totalGoing,
      totalMaybe,
      totalNotGoing,
      uniqueParticipants: 0,
      multiEventParticipants: 0,
      maxEventsJoined: 0,
      avgEventsPerUser: 0,
      waSentCount: 0,
    },
    authBreakdown: { googleSso: 0, emailGuest: 0 },
    multiEventDistribution: { one: 0, two: 0, threePlus: 0 },
    dailyTrend: [],
    eventBreakdown,
  };
}

export default function AdminPage() {
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(SESSION_KEY) || '');
  const [adminUser, setAdminUser] = useState(null);
  const [events, setEvents] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [users, setUsers] = useState([]);
  const [speakers, setSpeakers] = useState([]);
  const [products, setProducts] = useState([]);
  const [speakerInvites, setSpeakerInvites] = useState([]);
  const [topics, setTopics] = useState([]);
  const [specialQRs, setSpecialQRs] = useState([]);
  const [selectedEventForQr, setSelectedEventForQr] = useState(null);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState('');
  const [wasaplaConfigured, setWasaplaConfigured] = useState(false);
  const [backendOutdated, setBackendOutdated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'events' | 'users' | 'admins'
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [eventSearch, setEventSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [copiedId, setCopiedId] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const [selectedEventForRsvps, setSelectedEventForRsvps] = useState(null);
  const [rsvps, setRsvps] = useState([]);
  const [loadingRsvps, setLoadingRsvps] = useState(false);

  const isSuperAdmin = adminUser?.role === 'SUPER_ADMIN';
  const isCommittee = adminUser?.role === 'PANEL' || adminUser?.role === 'COMMITTEE';

  const applyDashboardPayload = useCallback((res, isInitialHydration = false) => {
    const role = String(res.admin?.role || 'ADMIN').toUpperCase();
    const email = String(res.admin?.email || '').toLowerCase();
    const hasNewBackend = Boolean(res.analytics);

    let visibleEvents = res.events || [];
    if (!hasNewBackend && role !== 'SUPER_ADMIN') {
      visibleEvents = visibleEvents.filter(
        (ev) => String(ev.created_by || '').trim().toLowerCase() === email
      );
    }

    setAdminUser({ ...res.admin, role, email });
    setEvents(visibleEvents);
    setAnalytics(res.analytics || buildFallbackAnalytics(visibleEvents));
    setAdmins(res.admins || []);
    setUsers(res.users || []);
    setSpeakers(res.speakers || []);
    setProducts(res.products || []);
    setSpeakerInvites(res.speakerInvites || []);
    setTopics(res.topics || []);
    setSpecialQRs(res.specialQRs || []);
    setSpreadsheetUrl(res.spreadsheetUrl || '');
    setWasaplaConfigured(Boolean(res.wasaplaConfigured));
    setBackendOutdated(!hasNewBackend);
    if (isInitialHydration) {
      if (role === 'PANEL' || role === 'COMMITTEE') {
        setActiveTab('topics');
      } else if (role !== 'SUPER_ADMIN') {
        setActiveTab((prev) => (prev === 'admins' || prev === 'users' || prev === 'api' ? 'dashboard' : prev));
      }
    }
  }, []);

  const loadDashboard = useCallback(async (token) => {
    if (!token) return;
    let hasCached = false;
    try {
      const raw = sessionStorage.getItem(ADMIN_DASHBOARD_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.tokenPrefix === token.slice(-16) && cached?.payload?.admin) {
          applyDashboardPayload(cached.payload, true);
          hasCached = true;
        }
      }
    } catch {}

    if (!hasCached) setLoading(true);
    setError('');
    try {
      const res = await adminGetDashboard(token);
      applyDashboardPayload(res, !hasCached);
      try {
        sessionStorage.setItem(
          ADMIN_DASHBOARD_CACHE_KEY,
          JSON.stringify({
            tokenPrefix: token.slice(-16),
            payload: res,
          })
        );
      } catch {}
    } catch (err) {
      setError(err.message || 'Pengesahan gagal.');
      setAdminUser(null);
      setEvents([]);
      setAnalytics(null);
      setAdmins([]);
      setUsers([]);
      setSpeakers([]);
      setSpeakerInvites([]);
      setTopics([]);
      setSpecialQRs([]);
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(ADMIN_DASHBOARD_CACHE_KEY);
      setIdToken('');
    } finally {
      setLoading(false);
    }
  }, [applyDashboardPayload]);

  useEffect(() => {
    if (idToken) {
      loadDashboard(idToken);
    }
  }, [idToken, loadDashboard]);

  const handleGoogleLogin = useCallback((credential) => {
    sessionStorage.setItem(SESSION_KEY, credential);
    setIdToken(credential);
  }, []);

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(ADMIN_DASHBOARD_CACHE_KEY);
    setIdToken('');
    setAdminUser(null);
    setEvents([]);
    setAnalytics(null);
    setAdmins([]);
    setUsers([]);
    setSpeakers([]);
    setSpeakerInvites([]);
    setTopics([]);
    setSpecialQRs([]);
    setError('');
    setActiveTab('dashboard');
  }

  async function handleCreateEvent(eventPayload) {
    await adminCreateEvent(idToken, eventPayload);
    await loadDashboard(idToken);
  }

  async function handleSaveEditedEvent(updates) {
    if (!editingEvent) return;
    await adminUpdateEvent(idToken, editingEvent.event_id, updates);
    await loadDashboard(idToken);
  }

  async function handleUpdateEvent(eventId, updates) {
    setUpdatingId(eventId);
    try {
      await adminUpdateEvent(idToken, eventId, updates);
      setEvents((prev) =>
        prev.map((ev) => (ev.event_id === eventId ? { ...ev, ...updates } : ev))
      );
    } catch (err) {
      alert(err.message || 'Gagal mengemas kini acara.');
    } finally {
      setUpdatingId('');
    }
  }

  async function handleViewAttendees(ev) {
    setSelectedEventForRsvps(ev);
    setRsvps([]);
    setLoadingRsvps(true);
    try {
      const res = await adminGetRsvps(idToken, ev.event_id);
      setRsvps(res.rsvps || []);
    } catch (err) {
      alert(err.message || 'Gagal mendapatkan senarai peserta.');
    } finally {
      setLoadingRsvps(false);
    }
  }

  function handleCopyLink(eventId) {
    const url = buildPublicEventUrl(eventId);
    navigator.clipboard.writeText(url);
    setCopiedId(eventId);
    setTimeout(() => setCopiedId(''), 2000);
  }

  function handleToggleSidebar() {
    if (window.innerWidth < 992) {
      setSidebarOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  }

  function selectNavTab(tab) {
    setActiveTab(tab);
    setSidebarOpen(false);
  }

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) =>
        ev.event_name.toLowerCase().includes(q) ||
        ev.event_id.toLowerCase().includes(q) ||
        (ev.location || '').toLowerCase().includes(q) ||
        (ev.created_by || '').toLowerCase().includes(q)
    );
  }, [events, eventSearch]);

  // AdminLTE Login Gate
  if (!idToken || (!adminUser && !loading)) {
    return (
      <div className="login-page bg-body-secondary min-vh-100">
        <div className="login-box">
          <div className="login-logo mb-3">
            <Link to="/" className="text-decoration-none">
              <b>RSVP</b> Admin
            </Link>
          </div>
          <div className="card card-outline card-primary shadow-sm">
            <div className="card-header text-center">
              <h1 className="h5 mb-0 fw-bold">Log Masuk Portal Admin</h1>
            </div>
            <div className="card-body login-card-body">
              <p className="login-box-msg small text-body-secondary">
                Log masuk menggunakan akaun Google yang didaftarkan dalam senarai{' '}
                <code>Admins</code>. Emel yang tidak berdaftar akan ditolak serta-merta.
              </p>

              {error && (
                <div className="alert alert-danger d-flex align-items-start gap-2 small" role="alert">
                  <Icon name="shield-x" className="mt-1" />
                  <span>{error}</span>
                </div>
              )}

              <div className="d-flex justify-content-center my-3">
                <GoogleSignInButton onSuccess={handleGoogleLogin} text="signin_with" />
              </div>

              <div className="border-top pt-3 text-center">
                <Link to="/" className="small text-decoration-none">
                  <Icon name="arrow-left" className="me-1" />
                  Kembali ke Portal Utama
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Initial loading screen before first dashboard payload
  if (loading && !adminUser) {
    return (
      <div className="login-page bg-body-secondary min-vh-100">
        <div className="text-center">
          <div className="spinner-border text-primary mb-2" role="status"></div>
          <p className="small text-body-secondary mb-0">Mengesahkan akses Admin...</p>
        </div>
      </div>
    );
  }

  const summary = analytics?.summary || {
    totalEvents: events.length,
    activeEvents: events.filter((e) => e.status === 'ACTIVE').length,
    totalGoing: events.reduce((acc, e) => acc + (e.counts?.going || 0), 0),
    uniqueParticipants: 0,
    multiEventParticipants: 0,
    totalRsvps: 0,
  };

  const tabTitle =
    activeTab === 'dashboard'
      ? 'Dashboard & Analitik'
      : activeTab === 'events'
        ? 'Pengurusan Acara'
        : activeTab === 'users'
          ? 'Peserta & Pelbagai Acara'
          : activeTab === 'speakers'
            ? 'Speaker & Jemputan'
            : activeTab === 'products'
              ? 'Senarai Produk (Products)'
              : activeTab === 'topics'
              ? 'Undian Topik'
              : activeTab === 'api'
                ? 'API & Panduan Eksport'
                : 'Pengurusan Admin';

  return (
    <div
      className={`layout-fixed sidebar-expand-lg sidebar-mini app-loaded bg-body-tertiary ${sidebarCollapsed ? 'sidebar-collapse' : ''
        } ${sidebarOpen ? 'sidebar-open' : ''}`}
    >
      <div className="app-wrapper">
        {/* AdminLTE Top Header */}
        <nav className="app-header navbar navbar-expand bg-body">
          <div className="container-fluid">
            <ul className="navbar-nav">
              <li className="nav-item">
                <button
                  type="button"
                  onClick={handleToggleSidebar}
                  className="nav-link btn btn-link text-body border-0"
                  aria-label="Togol bar sisi"
                >
                  <Icon name="list" className="fs-5" />
                </button>
              </li>
              <li className="nav-item d-none d-md-flex align-items-center">
                <span className="nav-link fw-semibold text-body-secondary">{tabTitle}</span>
              </li>
            </ul>

            <ul className="navbar-nav ms-auto align-items-center gap-2">
              <li className="nav-item d-none d-sm-inline-block">
                <span
                  className={`badge ${
                    isSuperAdmin
                      ? 'text-bg-danger'
                      : isCommittee
                      ? 'text-bg-info'
                      : 'text-bg-primary'
                  } text-uppercase`}
                >
                  {adminUser?.role}
                </span>
              </li>
              <li className="nav-item d-none d-md-inline-block">
                <span className="small text-body-secondary">{adminUser?.email}</span>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  onClick={() => loadDashboard(idToken)}
                  disabled={loading}
                  className="btn btn-outline-secondary btn-sm"
                  title="Muat semula data"
                >
                  <Icon name="arrow-clockwise" className={loading ? 'me-1' : ''} />
                  <span className="d-none d-sm-inline ms-1">Muat Semula</span>
                </button>
              </li>
              {!isCommittee && (
                <li className="nav-item">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="btn btn-primary btn-sm"
                  >
                    <Icon name="plus-lg" />
                    <span className="d-none d-sm-inline ms-1">Cipta Acara</span>
                  </button>
                </li>
              )}
              <li className="nav-item">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-outline-danger btn-sm"
                  title="Log Keluar"
                >
                  <Icon name="box-arrow-right" />
                  <span className="d-none d-lg-inline ms-1">Keluar</span>
                </button>
              </li>
            </ul>
          </div>
        </nav>

        {/* AdminLTE Dark Sidebar */}
        <aside className="app-sidebar bg-body-secondary shadow" data-bs-theme="dark">
          <div className="sidebar-brand">
            <Link to="/admin" className="brand-link">
              <Icon name="calendar2-check-fill" className="text-primary fs-4" />
              <span className="brand-text fw-light">
                <b>RSVP</b> Admin
              </span>
            </Link>
          </div>

          <div className="sidebar-wrapper">
            <nav className="mt-2">
              <ul className="nav sidebar-menu flex-column" role="menu">
                <li className="nav-header">NAVIGASI UTAMA</li>

                {!isCommittee && (
                  <>
                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('dashboard')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'dashboard' ? 'active' : ''
                          }`}
                      >
                        <Icon name="speedometer2" className="nav-icon" />
                        <p>Dashboard &amp; Analitik</p>
                      </button>
                    </li>

                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('events')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'events' ? 'active' : ''
                          }`}
                      >
                        <Icon name="calendar-event" className="nav-icon" />
                        <p>
                          Senarai Acara
                          <span className="nav-badge badge text-bg-secondary">{events.length}</span>
                        </p>
                      </button>
                    </li>

                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('speakers')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'speakers' ? 'active' : ''
                          }`}
                      >
                        <Icon name="mic" className="nav-icon" />
                        <p>
                          Speaker &amp; Jemputan
                          <span className="nav-badge badge text-bg-success">
                            {isSuperAdmin ? speakers.length : speakerInvites.length}
                          </span>
                        </p>
                      </button>
                    </li>

                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('products')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'products' ? 'active' : ''
                          }`}
                      >
                        <Icon name="stars" className="nav-icon" />
                        <p>
                          Senarai Produk
                          <span className="nav-badge badge text-bg-warning">
                            {products.length}
                          </span>
                        </p>
                      </button>
                    </li>
                  </>
                )}

                <li className="nav-item">
                  <button
                    type="button"
                    onClick={() => selectNavTab('topics')}
                    className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'topics' ? 'active' : ''
                      }`}
                  >
                    <Icon name="hand-thumbs-up" className="nav-icon" />
                    <p>
                      Undian Topik
                      <span className="nav-badge badge text-bg-primary">
                        {topics.filter((t) => (t.topic_type || 'VOTE') === 'VOTE').length}
                      </span>
                    </p>
                  </button>
                </li>

                {isSuperAdmin && (
                  <>
                    <li className="nav-header">KAWALAN SUPER ADMIN</li>
                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('users')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'users' ? 'active' : ''
                          }`}
                      >
                        <Icon name="people" className="nav-icon" />
                        <p>
                          Peserta &amp; Acara
                          <span className="nav-badge badge text-bg-info">{users.length}</span>
                        </p>
                      </button>
                    </li>

                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('admins')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'admins' ? 'active' : ''
                          }`}
                      >
                        <Icon name="shield-lock" className="nav-icon" />
                        <p>
                          Senarai Admin
                          <span className="nav-badge badge text-bg-warning">
                            {admins.filter((a) => a.role === 'ADMIN').length}
                          </span>
                        </p>
                      </button>
                    </li>

                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => selectNavTab('api')}
                        className={`nav-link w-100 text-start border-0 bg-transparent ${activeTab === 'api' ? 'active' : ''
                          }`}
                      >
                        <Icon name="key" className="nav-icon" />
                        <p>API &amp; Panduan</p>
                      </button>
                    </li>
                  </>
                )}

                <li className="nav-header">PAUTAN</li>
                <li className="nav-item">
                  <Link to="/" className="nav-link">
                    <Icon name="globe" className="nav-icon" />
                    <p>Portal Awam</p>
                  </Link>
                </li>
                {isSuperAdmin && spreadsheetUrl && (
                  <li className="nav-item">
                    <a
                      href={spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nav-link"
                    >
                      <Icon name="file-earmark-spreadsheet" className="nav-icon text-success" />
                      <p>Google Sheet</p>
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main className="app-main">
          <div className="app-content-header">
            <div className="container-fluid">
              <div className="row align-items-center">
                <div className="col-sm-6">
                  <h3 className="mb-0 fw-semibold">{tabTitle}</h3>
                </div>
                <div className="col-sm-6">
                  <ol className="breadcrumb float-sm-end mb-0 small">
                    <li className="breadcrumb-item">
                      <Link to="/">Portal</Link>
                    </li>
                    <li className="breadcrumb-item active" aria-current="page">
                      {tabTitle}
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          </div>

          <div className="app-content">
            <div className="container-fluid">
              {backendOutdated && (
                <div className="alert alert-warning py-2 px-3 small d-flex align-items-center gap-2 mb-3">
                  <Icon name="exclamation-triangle-fill" />
                  <span>
                    <strong>Google Apps Script masih menggunakan versi lama:</strong> Sila salin
                    semula kod <code>backend/Code.gs</code> ke Apps Script dan cipta{' '}
                    <strong>New version</strong> di <em>Deploy &rarr; Manage deployments</em> untuk
                    mengaktifkan trend harian, senarai Admin, dan direktori peserta pelbagai acara.
                  </span>
                </div>
              )}

              {!isSuperAdmin && !isCommittee && (
                <div className="alert alert-info py-2 px-3 small d-flex align-items-center gap-2 mb-3">
                  <Icon name="info-circle-fill" />
                  <span>
                    Mod <strong>ADMIN</strong>: Anda hanya boleh melihat dan menguruskan acara yang
                    dicipta oleh <strong>{adminUser?.email}</strong> sahaja.
                  </span>
                </div>
              )}

              {/* TAB 1: DASHBOARD & ANALYTICS */}
              {activeTab === 'dashboard' && (
                <div>
                  <div className="row">
                    <div className="col-lg-3 col-6">
                      <div className="small-box text-bg-primary">
                        <div className="inner">
                          <h3>{summary.totalEvents}</h3>
                          <p>Jumlah Acara</p>
                        </div>
                        <Icon name="calendar3" className="small-box-icon" />
                        <button
                          type="button"
                          onClick={() => selectNavTab('events')}
                          className="small-box-footer w-100 border-0 text-white text-decoration-none"
                        >
                          Lihat Acara <Icon name="arrow-right-circle" className="ms-1" />
                        </button>
                      </div>
                    </div>

                    <div className="col-lg-3 col-6">
                      <div className="small-box text-bg-success">
                        <div className="inner">
                          <h3>{summary.activeEvents}</h3>
                          <p>Acara Aktif</p>
                        </div>
                        <Icon name="check2-square" className="small-box-icon" />
                        <button
                          type="button"
                          onClick={() => selectNavTab('events')}
                          className="small-box-footer w-100 border-0 text-white text-decoration-none"
                        >
                          Urus Status <Icon name="arrow-right-circle" className="ms-1" />
                        </button>
                      </div>
                    </div>

                    <div className="col-lg-3 col-6">
                      <div className="small-box text-bg-info">
                        <div className="inner">
                          <h3>{summary.totalGoing}</h3>
                          <p>Jumlah Disahkan Hadir</p>
                        </div>
                        <Icon name="person-check-fill" className="small-box-icon" />
                        <button
                          type="button"
                          onClick={() => selectNavTab('events')}
                          className="small-box-footer w-100 border-0 text-dark text-decoration-none"
                        >
                          Semak RSVP ({summary.totalRsvps}){' '}
                          <Icon name="arrow-right-circle" className="ms-1" />
                        </button>
                      </div>
                    </div>

                    <div className="col-lg-3 col-6">
                      <div className="small-box text-bg-warning">
                        <div className="inner">
                          <h3>{summary.uniqueParticipants}</h3>
                          <p>
                            Peserta Unik ({summary.multiEventParticipants} pelbagai acara)
                          </p>
                        </div>
                        <Icon name="people-fill" className="small-box-icon" />
                        {isSuperAdmin ? (
                          <button
                            type="button"
                            onClick={() => selectNavTab('users')}
                            className="small-box-footer w-100 border-0 text-dark text-decoration-none"
                          >
                            Direktori Peserta <Icon name="arrow-right-circle" className="ms-1" />
                          </button>
                        ) : (
                          <span className="small-box-footer text-dark">
                            Purata {summary.avgEventsPerUser || 0} acara/peserta
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <Suspense
                    fallback={
                      <div className="card shadow-sm p-4 text-center small text-body-secondary">
                        <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                        Memuatkan carta analitik...
                      </div>
                    }
                  >
                    <AnalyticsCharts analytics={analytics} />
                  </Suspense>
                </div>
              )}

              {/* TAB 2: EVENTS LIST */}
              {activeTab === 'events' && (
                <div className="card card-primary card-outline">
                  <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <h3 className="card-title mb-0">
                      <Icon name="table" className="me-2" />
                      Senarai Acara ({filteredEvents.length})
                    </h3>
                    <div className="d-flex flex-wrap align-items-center gap-2 ms-auto">
                      <input
                        type="search"
                        className="form-control form-control-sm"
                        style={{ width: 220 }}
                        value={eventSearch}
                        onChange={(e) => setEventSearch(e.target.value)}
                        placeholder="Cari acara, lokasi atau ID..."
                      />
                      <button
                        type="button"
                        onClick={() => setShowCreateModal(true)}
                        className="btn btn-primary btn-sm"
                      >
                        <Icon name="plus-lg" className="me-1" />
                        Acara Baharu
                      </button>
                    </div>
                  </div>

                  <div className="card-body p-0">
                    {loading && events.length === 0 ? (
                      <div className="text-center py-5 text-body-secondary">
                        <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                        Memuatkan senarai acara...
                      </div>
                    ) : filteredEvents.length === 0 ? (
                      <div className="text-center py-5">
                        <p className="fw-semibold mb-1">Tiada acara ditemui</p>
                        <p className="small text-body-secondary mb-3">
                          Cipta acara pertama anda untuk menjana pautan RSVP.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowCreateModal(true)}
                          className="btn btn-primary btn-sm"
                        >
                          <Icon name="plus-lg" className="me-1" />
                          Cipta Acara
                        </button>
                      </div>
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-hover table-striped align-middle mb-0 small">
                          <thead className="table-light">
                            <tr>
                              <th className="ps-3">Acara</th>
                              <th>Tarikh &amp; Lokasi</th>
                              {isSuperAdmin && <th>Dicipta Oleh</th>}
                              <th className="text-center">Statistik RSVP</th>
                              <th>Mod Pengesahan</th>
                              <th>Auto WA</th>
                              <th className="text-end pe-3">Tindakan</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredEvents.map((ev) => (
                              <tr key={ev.event_id}>
                                <td className="ps-3">
                                  <div className="d-flex align-items-center gap-2 mb-1">
                                    <span
                                      className={`badge ${
                                        ev.status === 'ACTIVE'
                                          ? 'text-bg-success'
                                          : ev.status === 'DRAFT'
                                          ? 'text-bg-warning'
                                          : 'text-bg-secondary'
                                      }`}
                                    >
                                      {ev.status}
                                    </span>
                                    <code className="text-body-secondary">{ev.event_id}</code>
                                  </div>
                                  <div className="fw-bold">{ev.event_name}</div>
                                  {ev.speakers && ev.speakers.length > 0 && (
                                    <div className="d-flex flex-wrap gap-1 mt-1">
                                      {ev.speakers.map((sp) => (
                                        <span key={sp.speaker_id} className="badge text-bg-light border">
                                          <Icon name="mic" className="me-1" />
                                          {sp.name}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </td>

                                <td>
                                  <div>
                                    {formatEventSchedule(ev) || '—'}
                                  </div>
                                  <div
                                    className="text-body-secondary text-truncate"
                                    style={{ maxWidth: 200 }}
                                  >
                                    {ev.location || '—'}
                                  </div>
                                  {ev.maps_url && (
                                    <a
                                      href={ev.maps_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="small text-danger text-decoration-none"
                                    >
                                      <Icon name="geo-alt-fill" className="me-1" />Maps
                                    </a>
                                  )}
                                </td>

                                {isSuperAdmin && (
                                  <td className="text-body-secondary">
                                    {ev.created_by || '—'}
                                  </td>
                                )}

                                <td className="text-center">
                                  <span className="badge text-bg-success me-1">
                                    Hadir: {ev.counts?.going || 0}
                                    {ev.max_capacity > 0 ? `/${ev.max_capacity}` : ''}
                                  </span>
                                  <span className="badge text-bg-warning me-1">
                                    Mungkin: {ev.counts?.maybe || 0}
                                  </span>
                                  <span className="badge text-bg-secondary">
                                    Tidak: {ev.counts?.notGoing || 0}
                                  </span>
                                </td>

                                <td>
                                  <select
                                    aria-label="Mod Pengesahan"
                                    disabled={updatingId === ev.event_id}
                                    value={ev.auth_mode}
                                    onChange={(e) =>
                                      handleUpdateEvent(ev.event_id, { auth_mode: e.target.value })
                                    }
                                    className="form-select form-select-sm"
                                    style={{ minWidth: 120 }}
                                  >
                                    <option value="BOTH">BOTH</option>
                                    <option value="SSO_ONLY">SSO_ONLY</option>
                                    <option value="EMAIL_ONLY">EMAIL_ONLY</option>
                                  </select>
                                </td>

                                <td>
                                  <button
                                    type="button"
                                    disabled={updatingId === ev.event_id}
                                    onClick={() =>
                                      handleUpdateEvent(ev.event_id, {
                                        auto_reply_wa: !ev.auto_reply_wa,
                                      })
                                    }
                                    className={`btn btn-sm py-0 px-2 ${ev.auto_reply_wa ? 'btn-success' : 'btn-outline-secondary'
                                      }`}
                                  >
                                    {ev.auto_reply_wa ? 'ON' : 'OFF'}
                                  </button>
                                </td>

                                <td className="text-end pe-3">
                                  <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedEventForQr(ev)}
                                      className="btn btn-outline-dark btn-sm py-0 px-2"
                                      title="QR Check-in & QR Khas"
                                    >
                                      <Icon name="qr-code" className="me-1" />
                                      QR
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingEvent(ev)}
                                      className="btn btn-outline-info btn-sm py-0 px-2"
                                      title="Edit Acara"
                                    >
                                      <Icon name="pencil-square" className="me-1" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      disabled={updatingId === ev.event_id}
                                      onClick={() =>
                                        handleUpdateEvent(ev.event_id, {
                                          status: ev.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE',
                                        })
                                      }
                                      className={`btn btn-sm py-0 px-2 ${
                                        ev.status === 'ACTIVE'
                                          ? 'btn-outline-warning'
                                          : 'btn-outline-success'
                                      }`}
                                    >
                                      {ev.status === 'DRAFT'
                                        ? 'Terbitkan'
                                        : ev.status === 'ACTIVE'
                                        ? 'Tutup'
                                        : 'Buka'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleViewAttendees(ev)}
                                      className="btn btn-outline-primary btn-sm py-0 px-2"
                                    >
                                      <Icon name="people" className="me-1" />
                                      Peserta ({ev.counts?.total || 0})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyLink(ev.event_id)}
                                      className="btn btn-outline-secondary btn-sm py-0 px-2"
                                      title="Salin Pautan RSVP"
                                    >
                                      <i
                                        className={`bi ${copiedId === ev.event_id ? 'bi-check-lg text-success' : 'bi-clipboard'
                                          }`}
                                      ></i>
                                    </button>
                                    <Link
                                      to={`/event/${ev.event_id}`}
                                      className={`btn btn-sm py-0 px-2 ${
                                        ev.status === 'DRAFT' ? 'btn-warning' : 'btn-dark'
                                      }`}
                                      title={
                                        ev.status === 'DRAFT'
                                          ? 'Preview Draf Acara'
                                          : 'Buka Halaman Acara'
                                      }
                                    >
                                      {ev.status === 'DRAFT' ? (
                                        <>
                                          <Icon name="eye" className="me-1" />Preview
                                        </>
                                      ) : (
                                        <Icon name="box-arrow-up-right" />
                                      )}
                                    </Link>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: SUPER_ADMIN USER MULTI-EVENT PARTICIPATION */}
              {activeTab === 'users' && isSuperAdmin && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <UserParticipationPanel
                    idToken={idToken}
                    users={users}
                    analytics={analytics}
                    onUsersUpdated={(updated) => setUsers(updated)}
                  />
                </Suspense>
              )}

              {/* TAB 4: SPEAKERS & DYNAMIC INVITE LINKS */}
              {activeTab === 'speakers' && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <SpeakersPanel
                    idToken={idToken}
                    isSuperAdmin={isSuperAdmin}
                    events={events}
                    speakers={speakers}
                    invites={speakerInvites}
                    onSpeakersUpdated={(updated) => setSpeakers(updated)}
                    onInvitesUpdated={(updated) => setSpeakerInvites(updated)}
                  />
                </Suspense>
              )}

              {/* TAB 4B: PRODUCTS TABLE LIST */}
              {activeTab === 'products' && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <ProductsListPanel
                    idToken={idToken}
                    events={events}
                    products={products}
                    onProductsUpdated={(updated) => setProducts(updated)}
                  />
                </Suspense>
              )}

              {/* TAB 5: TOPIC VOTING (PANEL + COMMITTEE + ADMIN + SUPER_ADMIN) */}
              {activeTab === 'topics' && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <TopicVotingPanel
                    idToken={idToken}
                    isCommittee={isCommittee}
                    topics={topics}
                    onTopicsUpdated={(updated) => setTopics(updated)}
                  />
                </Suspense>
              )}

              {/* TAB 6: SUPER_ADMIN ADMIN MANAGEMENT */}
              {activeTab === 'admins' && isSuperAdmin && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <AdminManagementPanel
                    idToken={idToken}
                    admins={admins}
                    currentAdminEmail={adminUser?.email}
                    onAdminsUpdated={(updatedAdmins) => setAdmins(updatedAdmins)}
                  />
                </Suspense>
              )}

              {/* TAB 7: SUPER_ADMIN API KEY & GUIDE */}
              {activeTab === 'api' && isSuperAdmin && (
                <Suspense fallback={<div className="p-4 text-center small text-body-secondary">Memuatkan...</div>}>
                  <ApiGuidePanel idToken={idToken} />
                </Suspense>
              )}
            </div>
          </div>
        </main>

        {/* AdminLTE Footer */}
        <footer className="app-footer small">
          <div className="float-end d-none d-sm-inline text-body-secondary">
            Bootstrap 5.3 &bull; AdminLTE 4
          </div>
          <strong>Sistem RSVP Pelbagai Acara</strong> &bull; Peranan:{' '}
          <span className="fw-semibold">{adminUser?.role}</span>
        </footer>

        {/* Mobile sidebar backdrop */}
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        ></div>
      </div>

      <Suspense fallback={null}>
        {showCreateModal && (
          <CreateEventModal
            speakers={speakers}
            onClose={() => setShowCreateModal(false)}
            onCreate={handleCreateEvent}
          />
        )}

        {editingEvent && (
          <CreateEventModal
            speakers={speakers}
            initialEvent={editingEvent}
            onClose={() => setEditingEvent(null)}
            onCreate={handleSaveEditedEvent}
          />
        )}

        {selectedEventForRsvps && (
          <AttendeeListModal
            idToken={idToken}
            event={selectedEventForRsvps}
            rsvps={rsvps}
            loading={loadingRsvps}
            wasaplaConfigured={wasaplaConfigured}
            onRsvpsUpdated={setRsvps}
            onEventUpdated={(eventId, updates) => {
              setEvents((prev) =>
                prev.map((ev) => (ev.event_id === eventId ? { ...ev, ...updates } : ev))
              );
              setSelectedEventForRsvps((prev) =>
                prev && prev.event_id === eventId ? { ...prev, ...updates } : prev
              );
            }}
            onClose={() => setSelectedEventForRsvps(null)}
          />
        )}

        {selectedEventForQr && (
          <EventQrModal
            idToken={idToken}
            event={selectedEventForQr}
            specialQRs={specialQRs}
            onQRsUpdated={(updated) => setSpecialQRs(updated)}
            onClose={() => setSelectedEventForQr(null)}
          />
        )}
      </Suspense>
    </div>
  );
}
