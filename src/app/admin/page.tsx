'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  RefreshCw,
  Search,
  FileText,
  Camera,
  Lock,
  LogOut,
  X,
  ExternalLink,
  Smartphone,
  BookOpen,
  LayoutDashboard,
  CreditCard,
  Server,
  ChevronRight,
  Activity,
  ShieldAlert,
  TrendingUp,
  Wifi,
  WifiOff,
  Zap,
  Clock,
  Sparkles,
} from 'lucide-react';

interface BackendNodeConfig {
  id: string;
  name: string;
  role: string;
  url: string;
}

const BACKEND_NODES: BackendNodeConfig[] = [
  {
    id: 'azure',
    name: 'Azure Primary',
    role: 'Main Fast Production Node',
    url: 'https://farmer-card-f6fradh5cde3esgq.indiasouthcentral-01.azurewebsites.net',
  },
  {
    id: 'render1',
    name: 'Render Backup 1',
    role: 'Failover Cloud Node',
    url: 'https://agristack-extension.onrender.com',
  },
  {
    id: 'render2',
    name: 'Render Backup 2',
    role: 'Secondary Failover Node',
    url: 'https://agristack-extension-qaau.onrender.com',
  },
];

interface CardSummary {
  session_id: string;
  order_id: string;
  tx_id: string;
  time_ist: string;
  amount_inr: number;
  payment_group: string;
  source: string;
  farmer_name: string;
  farmer_id: string;
  state_code: string;
  aadhaar: string;
  dob: string;
  gender: string;
  phone: string;
  address: string;
  land_count: number;
  has_photo: boolean;
  health_status: 'OK' | 'NO_PHOTO' | 'FAULTY' | 'BOOK';
  issues: string[];
  issue_origin: string;
  pdf_url: string;
}

interface ReportStats {
  total_paid: number;
  total_amount_inr: number;
  ok_count: number;
  no_photo_count: number;
  faulty_count: number;
  book_count: number;
  backend_error_count: number;
}

interface DailyReportResponse {
  status: string;
  date: string;
  stats: ReportStats;
  cards: CardSummary[];
  notify_phone: string;
  ntfy_topic: string;
  ntfy_url: string;
  sms_configured: boolean;
  telegram_configured: boolean;
}

interface InspectResponse {
  status: string;
  card: CardSummary;
  land_records: Array<{ khata?: string; khasra?: string; area?: string }>;
  front_image: string;
  back_image: string;
}

interface NodeHealthState {
  id: string;
  name: string;
  role: string;
  url: string;
  status: 'checking' | 'online' | 'degraded' | 'offline';
  latencyMs: number | null;
  cashfreeEnabled?: boolean;
  harfbuzzEnabled?: boolean;
  templatesOk?: boolean;
  version?: string;
  errorText?: string;
  checkedAt?: string;
}

interface SecurityAlertItem {
  id: number;
  event_type: string;
  ip_address: string;
  farmer_id: string;
  details: string;
  created_at: string;
}

type ActiveTab = 'overview' | 'cards' | 'servers' | 'alerts';

function getTodayIST(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function getYesterdayIST(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000 - 24 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function formatTimeNowIST(): string {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date().toTimeString().slice(0, 8);
  }
}

function getInitials(name: string): string {
  const parts = String(name || 'FC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function AdminMobileApp() {
  const [adminKey, setAdminKey] = useState<string>('');
  const [keyInput, setKeyInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isReady, setIsReady] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIST());
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [activeServer, setActiveServer] = useState<string>(BACKEND_NODES[0].url);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const [nodeHealthList, setNodeHealthList] = useState<NodeHealthState[]>(
    BACKEND_NODES.map((n) => ({
      ...n,
      status: 'checking',
      latencyMs: null,
    }))
  );
  const [checkingServers, setCheckingServers] = useState<boolean>(false);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertItem[]>([]);

  const [filterTab, setFilterTab] = useState<'ALL' | 'ISSUES' | 'OK' | 'BOOK'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [inspectOpen, setInspectOpen] = useState<boolean>(false);
  const [inspectLoading, setInspectLoading] = useState<boolean>(false);
  const [inspectData, setInspectData] = useState<InspectResponse | null>(null);
  const [inspectError, setInspectError] = useState<string>('');
  const [inspectServer, setInspectServer] = useState<string>(BACKEND_NODES[0].url);

  const [notifyStatus, setNotifyStatus] = useState<string>('');
  const [sendingNotify, setSendingNotify] = useState<boolean>(false);

  // Pull-to-refresh touch tracking
  const [pullY, setPullY] = useState<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const lastAutoSyncTsRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('farmer_admin_key') || '';
      if (saved) setAdminKey(saved);
      setIsReady(true);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/admin-sw.js').catch(() => {});
      }
    }
  }, []);

  const pingSingleNode = useCallback(async (node: BackendNodeConfig): Promise<NodeHealthState> => {
    const start = performance.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(`${node.url}/health?_t=${Date.now()}`, {
        cache: 'no-store',
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      const elapsed = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          ...node,
          status: 'degraded',
          latencyMs: elapsed,
          errorText: `HTTP ${res.status}`,
          checkedAt: formatTimeNowIST(),
        };
      }
      const data = await res.json();
      const templatesOk = Boolean(data.front_template_present && data.back_template_present);
      const ok = data.status === 'online' && Boolean(data.cashfree_enabled) && templatesOk;
      return {
        ...node,
        status: ok ? 'online' : 'degraded',
        latencyMs: elapsed,
        cashfreeEnabled: Boolean(data.cashfree_enabled),
        harfbuzzEnabled: Boolean(data.harfbuzz_enabled),
        templatesOk,
        version: String(data.version || '2.1'),
        checkedAt: formatTimeNowIST(),
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      return {
        ...node,
        status: 'offline',
        latencyMs: null,
        errorText: err instanceof Error && err.name === 'AbortError' ? 'Timeout / Sleeping' : 'Unreachable',
        checkedAt: formatTimeNowIST(),
      };
    }
  }, []);

  const checkAllBackends = useCallback(async () => {
    setCheckingServers(true);
    setNodeHealthList((prev) => prev.map((n) => ({ ...n, status: 'checking' })));
    try {
      const results = await Promise.all(BACKEND_NODES.map((node) => pingSingleNode(node)));
      setNodeHealthList(results);
    } finally {
      setCheckingServers(false);
    }
  }, [pingSingleNode]);

  const wakeSingleNode = async (node: BackendNodeConfig) => {
    setNodeHealthList((prev) =>
      prev.map((n) => (n.id === node.id ? { ...n, status: 'checking', errorText: undefined } : n))
    );
    const updated = await pingSingleNode(node);
    setNodeHealthList((prev) => prev.map((n) => (n.id === node.id ? updated : n)));
  };

  const fetchWithFailover = useCallback(
    async (path: string, keyVal: string, accept404TryNext = false) => {
      let lastErr: Error | null = null;
      const sep = path.includes('?') ? '&' : '?';
      for (const node of BACKEND_NODES) {
        try {
          const res = await fetch(`${node.url}${path}${sep}_ts=${Date.now()}`, {
            headers: { 'X-Admin-Key': keyVal },
            cache: 'no-store',
          });
          if (res.status === 403) {
            throw new Error('INVALID_KEY');
          }
          if (res.status === 404 && accept404TryNext) {
            lastErr = new Error('Record not found on server');
            continue;
          }
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          setActiveServer(node.url);
          return { data: await res.json(), server: node.url };
        } catch (err: unknown) {
          if (err instanceof Error && err.message === 'INVALID_KEY') {
            throw err;
          }
          lastErr = err instanceof Error ? err : new Error('Server unreachable');
        }
      }
      throw lastErr || new Error('All servers unreachable');
    },
    []
  );

  const loadSecurityAlerts = useCallback(
    async (keyVal: string) => {
      try {
        const { data } = await fetchWithFailover(
          `/security_logs?key=${encodeURIComponent(keyVal)}`,
          keyVal
        );
        if (Array.isArray(data?.alerts)) {
          setSecurityAlerts(data.alerts.slice(0, 12));
        }
      } catch {
        // Optional telemetry; ignore silently
      }
    },
    [fetchWithFailover]
  );

  const loadDailyReport = useCallback(
    async (dateStr: string, keyVal: string) => {
      if (!keyVal) return;
      setLoading(true);
      setErrorMsg('');
      setAuthError('');
      try {
        const { data } = await fetchWithFailover(
          `/api/admin/daily_report?date=${encodeURIComponent(dateStr)}&key=${encodeURIComponent(keyVal)}`,
          keyVal
        );
        setReport(data as DailyReportResponse);
        setLastSyncedAt(formatTimeNowIST());
        lastAutoSyncTsRef.current = Date.now();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load';
        if (msg === 'INVALID_KEY') {
          setAuthError('Wrong Admin Key. Please enter the valid ADMIN_API_KEY.');
          setAdminKey('');
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem('farmer_admin_key');
          }
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [fetchWithFailover]
  );

  const refreshEverything = useCallback(
    async (dateStr = selectedDate, keyVal = adminKey) => {
      if (!keyVal) return;
      await Promise.all([
        loadDailyReport(dateStr, keyVal),
        checkAllBackends(),
        loadSecurityAlerts(keyVal),
      ]);
    },
    [selectedDate, adminKey, loadDailyReport, checkAllBackends, loadSecurityAlerts]
  );

  // Initial load whenever key or selected date changes
  useEffect(() => {
    if (isReady && adminKey) {
      refreshEverything(selectedDate, adminKey);
    }
  }, [isReady, adminKey, selectedDate, refreshEverything]);

  // Auto-fetch latest record every time app is opened, focused, or brought back from background!
  useEffect(() => {
    if (!isReady || !adminKey || typeof window === 'undefined') return;
    const triggerAutoRefresh = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastAutoSyncTsRef.current < 4000) return;
      refreshEverything(selectedDate, adminKey);
    };
    document.addEventListener('visibilitychange', triggerAutoRefresh);
    window.addEventListener('focus', triggerAutoRefresh);
    window.addEventListener('pageshow', triggerAutoRefresh);
    return () => {
      document.removeEventListener('visibilitychange', triggerAutoRefresh);
      window.removeEventListener('focus', triggerAutoRefresh);
      window.removeEventListener('pageshow', triggerAutoRefresh);
    };
  }, [isReady, adminKey, selectedDate, refreshEverything]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (typeof window !== 'undefined' && window.scrollY <= 4) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const diff = e.touches[0].clientY - touchStartYRef.current;
    if (diff > 0) {
      setPullY(Math.min(diff * 0.45, 72));
    }
  };

  const handleTouchEnd = () => {
    if (pullY >= 52 && !loading) {
      refreshEverything(selectedDate, adminKey);
    }
    setPullY(0);
    touchStartYRef.current = null;
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) return;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('farmer_admin_key', trimmed);
    }
    setAdminKey(trimmed);
  };

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('farmer_admin_key');
    }
    setAdminKey('');
    setReport(null);
  };

  const openInspector = async (card: CardSummary) => {
    if (!card.session_id) return;
    setInspectOpen(true);
    setInspectLoading(true);
    setInspectError('');
    setInspectData(null);
    try {
      const { data, server } = await fetchWithFailover(
        `/api/admin/card_inspect?session_id=${encodeURIComponent(card.session_id)}&key=${encodeURIComponent(adminKey)}`,
        adminKey,
        true
      );
      setInspectServer(server);
      setInspectData(data as InspectResponse);
    } catch (err: unknown) {
      setInspectError(err instanceof Error ? err.message : 'Could not inspect card');
    } finally {
      setInspectLoading(false);
    }
  };

  const triggerTestNotification = async () => {
    setSendingNotify(true);
    setNotifyStatus('');
    try {
      const res = await fetch(
        `${activeServer}/api/admin/trigger_daily_digest?date=${encodeURIComponent(selectedDate)}&key=${encodeURIComponent(adminKey)}`,
        { method: 'POST', headers: { 'X-Admin-Key': adminKey }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok) {
        const ch = data.channels || {};
        setNotifyStatus(
          `Alert sent! Push (ntfy): ${ch.ntfy || 'ok'} | SMS (${data.notify_phone}): ${ch.fast2sms || 'key pending'}`
        );
      } else {
        setNotifyStatus(`Error: ${data.error || 'Failed to send'}`);
      }
    } catch (err: unknown) {
      setNotifyStatus(`Error: ${err instanceof Error ? err.message : 'Network error'}`);
    } finally {
      setSendingNotify(false);
    }
  };

  const filteredCards = useMemo(() => {
    if (!report?.cards) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.cards.filter((c) => {
      if (filterTab === 'ISSUES' && c.health_status !== 'FAULTY' && c.health_status !== 'NO_PHOTO') {
        return false;
      }
      if (filterTab === 'OK' && c.health_status !== 'OK') return false;
      if (filterTab === 'BOOK' && c.health_status !== 'BOOK') return false;
      if (!q) return true;
      return (
        c.farmer_name.toLowerCase().includes(q) ||
        c.farmer_id.toLowerCase().includes(q) ||
        c.aadhaar.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.order_id.toLowerCase().includes(q) ||
        c.tx_id.toLowerCase().includes(q)
      );
    });
  }, [report, filterTab, searchQuery]);

  // Hourly bucket distribution for Stripe-style mini bar chart
  const hourlyBuckets = useMemo(() => {
    const counts = new Array(24).fill(0);
    if (!report?.cards) return { bars: counts.slice(6, 23), labels: [] as string[], max: 1 };
    for (const c of report.cards) {
      const match = String(c.time_ist || '').match(/\s(\d{2}):/);
      if (match) {
        const hr = parseInt(match[1], 10);
        if (hr >= 0 && hr < 24) counts[hr] += 1;
      }
    }
    const sliced = counts.slice(6, 23); // 6 AM to 10 PM IST
    const maxVal = Math.max(1, ...sliced);
    return { bars: sliced, max: maxVal };
  }, [report]);

  const onlineServerCount = useMemo(
    () => nodeHealthList.filter((n) => n.status === 'online').length,
    [nodeHealthList]
  );

  if (!isReady) return null;

  if (!adminKey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#064E3B] via-[#065F46] to-slate-900 p-5">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/40 p-6 space-y-5"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-900 tracking-tight">Farmer Card Admin</h1>
              <p className="text-xs font-medium text-slate-500">Live Sales, PDF Inspector &amp; Server Pulse</p>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {authError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Admin Access Key
            </label>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Enter ADMIN_API_KEY"
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white transition"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white font-bold text-sm shadow-lg shadow-emerald-700/25 transition active:scale-[0.98]"
          >
            Unlock Mobile App
          </button>
        </form>
      </div>
    );
  }

  const stats = report?.stats;
  const issueTotal = (stats?.no_photo_count || 0) + (stats?.faulty_count || 0);
  const totalDenominator = Math.max(1, stats?.total_paid || 0);
  const okPct = Math.round(((stats?.ok_count || 0) / totalDenominator) * 100);
  const noPhotoPct = Math.round(((stats?.no_photo_count || 0) / totalDenominator) * 100);
  const faultyPct = Math.round(((stats?.faulty_count || 0) / totalDenominator) * 100);

  return (
    <div
      className="min-h-screen bg-[#F4F6F5] pb-28 max-w-2xl mx-auto relative"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Pull-to-refresh feedback strip */}
      {pullY > 10 && (
        <div
          className="flex items-center justify-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-100/90 transition-all overflow-hidden"
          style={{ height: `${Math.round(pullY)}px` }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pullY >= 52 ? 'animate-spin' : ''}`} />
          <span>{pullY >= 52 ? 'Release to fetch latest data...' : 'Pull down to refresh'}</span>
        </div>
      )}

      {/* Top Glassmorphic Sticky App Bar */}
      <header className="sticky top-0 z-30 bg-[#064E3B]/95 backdrop-blur-xl text-white px-4 pt-3.5 pb-3 shadow-lg shadow-emerald-950/15 border-b border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-emerald-500/25 border border-emerald-400/30 text-sm">
                🌾
              </span>
              <h1 className="text-[15px] font-black tracking-tight truncate">
                Farmer Card Admin
              </h1>
            </div>
            <div className="flex items-center gap-2 mt-1 text-[11px] text-emerald-100/90">
              <span className="inline-flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    loading
                      ? 'bg-amber-400 animate-ping'
                      : onlineServerCount > 0
                        ? 'bg-emerald-400 animate-pulse'
                        : 'bg-red-400'
                  }`}
                />
                {loading
                  ? 'Syncing latest...'
                  : lastSyncedAt
                    ? `Synced ${lastSyncedAt}`
                    : 'Ready'}
              </span>
              <span className="text-emerald-300/60">•</span>
              <button
                onClick={() => setActiveTab('servers')}
                className="underline decoration-emerald-400/50 underline-offset-2 font-semibold"
              >
                {onlineServerCount}/{nodeHealthList.length} Backends OK
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => refreshEverything(selectedDate, adminKey)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 transition text-xs font-bold border border-white/15"
              title="Refresh Latest Records & Servers"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl bg-black/20 hover:bg-black/35 active:scale-95 transition border border-white/10"
              title="Lock App"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Date Pill Strip */}
        {(activeTab === 'overview' || activeTab === 'cards') && (
          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              onClick={() => setSelectedDate(getTodayIST())}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                selectedDate === getTodayIST()
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'bg-white/10 text-emerald-100 hover:bg-white/20'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setSelectedDate(getYesterdayIST())}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                selectedDate === getYesterdayIST()
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'bg-white/10 text-emerald-100 hover:bg-white/20'
              }`}
            >
              Yesterday
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1 rounded-full bg-white/10 text-white text-xs font-bold border border-white/15 focus:outline-none"
            />
            <a
              href={`${activeServer}/api/admin/export_daily_pdf?date=${encodeURIComponent(selectedDate)}&key=${encodeURIComponent(adminKey)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-sm whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>All PDF</span>
            </a>
          </div>
        )}
      </header>

      <main className="p-3.5 space-y-3.5">
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center justify-between gap-2">
            <span>⚠️ {errorMsg}</span>
            <button
              onClick={() => refreshEverything(selectedDate, adminKey)}
              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold"
            >
              Retry
            </button>
          </div>
        )}

        {/* ==================== TAB 1: OVERVIEW (BENTO ANALYTICS) ==================== */}
        {activeTab === 'overview' && (
          <>
            {/* Hero Sales & Card Progress Bento Card */}
            <section className="rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] text-white p-5 shadow-xl shadow-emerald-950/15 relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl pointer-events-none" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-emerald-100 border border-white/10">
                    <TrendingUp className="w-3 h-3 text-emerald-300" />
                    <span>Sales • {report?.date || selectedDate}</span>
                  </div>
                  <div className="mt-2.5 text-4xl font-black tracking-tight tabular-nums">
                    ₹{stats ? Math.round(stats.total_amount_inr).toLocaleString('en-IN') : '0'}
                  </div>
                  <p className="text-xs text-emerald-100/90 mt-1 font-medium tabular-nums">
                    {stats?.total_paid || 0} Total Paid Orders •{' '}
                    {(stats?.total_paid || 0) - (stats?.book_count || 0)} Cards •{' '}
                    {stats?.book_count || 0} Books
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('cards')}
                  className="px-3 py-2 rounded-2xl bg-white text-emerald-950 text-xs font-black shadow-md active:scale-95 transition flex items-center gap-1 shrink-0"
                >
                  <span>View List</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Multi-Segment Quality Progress Bar */}
              <div className="mt-5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-100/90">
                  <span>Card Quality Breakdown</span>
                  <span className="tabular-nums">
                    {okPct}% Valid • {noPhotoPct}% No Photo • {faultyPct}% Faulty
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-black/25 overflow-hidden flex">
                  <div
                    className="bg-emerald-400 h-full transition-all"
                    style={{ width: `${okPct}%` }}
                  />
                  <div
                    className="bg-amber-400 h-full transition-all"
                    style={{ width: `${noPhotoPct}%` }}
                  />
                  <div
                    className="bg-rose-400 h-full transition-all"
                    style={{ width: `${faultyPct}%` }}
                  />
                </div>
              </div>
            </section>

            {/* 2x2 Secondary Bento KPI Tiles */}
            {stats && (
              <section className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    setFilterTab('OK');
                    setActiveTab('cards');
                  }}
                  className="text-left bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-sm hover:border-emerald-300 transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                      Valid OK Cards
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                    {stats.ok_count}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                    Ready &amp; Photo verified
                  </div>
                </button>

                <button
                  onClick={() => {
                    setFilterTab('ISSUES');
                    setActiveTab('cards');
                  }}
                  className="text-left bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-sm hover:border-amber-300 transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                      No Photo / Issues
                    </span>
                    <Camera className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-black text-amber-700 mt-1 tabular-nums">
                    {stats.no_photo_count}{' '}
                    <span className="text-sm font-bold text-rose-600">
                      (+{stats.faulty_count} faulty)
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    Tap to inspect &amp; verify
                  </div>
                </button>

                <button
                  onClick={() => setActiveTab('servers')}
                  className="text-left bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-sm hover:border-emerald-300 transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                      Backend Errors
                    </span>
                    <Activity
                      className={`w-4 h-4 ${
                        stats.backend_error_count > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    />
                  </div>
                  <div
                    className={`text-2xl font-black mt-1 tabular-nums ${
                      stats.backend_error_count > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {stats.backend_error_count}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {stats.backend_error_count === 0
                      ? 'System running smoothly'
                      : 'Needs code attention'}
                  </div>
                </button>

                <button
                  onClick={() => {
                    setFilterTab('BOOK');
                    setActiveTab('cards');
                  }}
                  className="text-left bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-sm hover:border-blue-300 transition active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                      Website Books
                    </span>
                    <BookOpen className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-2xl font-black text-blue-700 mt-1 tabular-nums">
                    {stats.book_count}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    Manual handbook orders
                  </div>
                </button>
              </section>
            )}

            {/* Hourly Sales Pulse Chart + Backend Live Strip */}
            <section className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                    Hourly Activity (6 AM – 10 PM IST)
                  </h2>
                  <p className="text-[11px] text-slate-500">Live volume curve for {selectedDate}</p>
                </div>
                <Sparkles className="w-4 h-4 text-emerald-600" />
              </div>

              <div className="flex items-end gap-1 h-16 pt-2">
                {hourlyBuckets.bars.map((val, idx) => {
                  const pct = Math.max(8, Math.round((val / hourlyBuckets.max) * 100));
                  return (
                    <div
                      key={idx}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                      title={`${idx + 6}:00 — ${val} orders`}
                    >
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          val > 0 ? 'bg-emerald-600' : 'bg-slate-100'
                        }`}
                        style={{ height: `${val > 0 ? pct : 10}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-bold text-slate-400">
                <span>6 AM</span>
                <span>12 PM</span>
                <span>6 PM</span>
                <span>10 PM</span>
              </div>
            </section>

            {/* Live Backend Quick Status Card */}
            <section className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Live Backend Health</span>
                </h2>
                <button
                  onClick={checkAllBackends}
                  disabled={checkingServers}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold"
                >
                  <RefreshCw className={`w-3 h-3 ${checkingServers ? 'animate-spin' : ''}`} />
                  <span>Ping All</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {nodeHealthList.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => setActiveTab('servers')}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      n.status === 'online'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : n.status === 'checking'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-rose-50 border-rose-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          n.status === 'online'
                            ? 'bg-emerald-500'
                            : n.status === 'checking'
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-rose-500'
                        }`}
                      />
                      <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                        {n.latencyMs ? `${n.latencyMs}ms` : n.status}
                      </span>
                    </div>
                    <div className="text-[11px] font-extrabold text-slate-900 mt-1 truncate">
                      {n.name}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Cards Preview */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                  Recent Activity ({report?.cards?.length || 0})
                </h2>
                <button
                  onClick={() => setActiveTab('cards')}
                  className="text-xs font-bold text-emerald-700 flex items-center gap-0.5"
                >
                  <span>See all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2">
                {(report?.cards || []).slice(0, 6).map((c, idx) => (
                  <CardListRow
                    key={c.session_id || c.order_id || idx}
                    card={c}
                    onSelect={() => openInspector(c)}
                  />
                ))}
                {!loading && (!report?.cards || report.cards.length === 0) && (
                  <div className="text-center py-8 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 font-semibold">
                    No paid orders found for {selectedDate}.
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* ==================== TAB 2: FULL SEARCHABLE CARDS LEDGER ==================== */}
        {activeTab === 'cards' && (
          <section className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Farmer Name, ID, Aadhaar last 4, Phone..."
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-slate-200/80 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'ALL', label: `All (${report?.cards?.length || 0})` },
                  { id: 'ISSUES', label: `Issues (${issueTotal})` },
                  { id: 'OK', label: `OK (${stats?.ok_count || 0})` },
                  { id: 'BOOK', label: `Books (${stats?.book_count || 0})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${
                    filterTab === tab.id
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {loading && (!report?.cards || report.cards.length === 0) ? (
                <div className="text-center py-12 text-slate-500 text-sm font-medium">
                  Fetching live Cashfree + Server records...
                </div>
              ) : filteredCards.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 text-slate-500 text-sm font-semibold">
                  No cards match your filter for {selectedDate}.
                </div>
              ) : (
                filteredCards.map((c, idx) => (
                  <CardListRow
                    key={c.session_id || c.order_id || idx}
                    card={c}
                    onSelect={() => openInspector(c)}
                  />
                ))
              )}
            </div>
          </section>
        )}

        {/* ==================== TAB 3: LIVE SERVERS & SYSTEM DIAGNOSTICS ==================== */}
        {activeTab === 'servers' && (
          <section className="space-y-3.5">
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-5 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black">Backend Cloud Monitor</h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Check server status or wake sleeping Render/Azure nodes immediately.
                  </p>
                </div>
                {onlineServerCount === nodeHealthList.length ? (
                  <Wifi className="w-6 h-6 text-emerald-400" />
                ) : (
                  <WifiOff className="w-6 h-6 text-amber-400" />
                )}
              </div>
              <button
                onClick={() => refreshEverything(selectedDate, adminKey)}
                disabled={checkingServers}
                className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition active:scale-[0.98]"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {checkingServers
                    ? 'Pinging All Backends...'
                    : 'Wake & Refresh All 3 Backends Now'}
                </span>
              </button>
            </div>

            <div className="space-y-2.5">
              {nodeHealthList.map((n) => (
                <div
                  key={n.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            n.status === 'online'
                              ? 'bg-emerald-500'
                              : n.status === 'checking'
                                ? 'bg-amber-400 animate-ping'
                                : 'bg-rose-500'
                          }`}
                        />
                        <h3 className="text-sm font-black text-slate-900">{n.name}</h3>
                        {activeServer === n.url && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{n.role}</p>
                    </div>
                    <button
                      onClick={() => wakeSingleNode(n)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 active:scale-95 transition"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${n.status === 'checking' ? 'animate-spin' : ''}`}
                      />
                      <span>Wake / Ping</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5">
                    <div>
                      <div className="text-slate-400 font-semibold">Latency</div>
                      <div className="font-extrabold text-slate-800 tabular-nums">
                        {n.latencyMs !== null ? `${n.latencyMs} ms` : n.errorText || 'Checking'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold">Cashfree</div>
                      <div
                        className={`font-extrabold ${
                          n.cashfreeEnabled ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {n.cashfreeEnabled === undefined ? '...' : n.cashfreeEnabled ? 'ON' : 'OFF'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold">Fonts &amp; PNG</div>
                      <div
                        className={`font-extrabold ${
                          n.templatesOk && n.harfbuzzEnabled
                            ? 'text-emerald-700'
                            : 'text-amber-600'
                        }`}
                      >
                        {n.templatesOk === undefined
                          ? '...'
                          : n.templatesOk && n.harfbuzzEnabled
                            ? 'OK'
                            : 'Check'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Security Bypass / Tamper Attempts Log */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Recent Security Events</span>
                </h3>
                <button
                  onClick={() => loadSecurityAlerts(adminKey)}
                  className="text-xs font-bold text-emerald-700"
                >
                  Reload
                </button>
              </div>
              {securityAlerts.length === 0 ? (
                <p className="text-xs text-slate-500">No recent tamper or bypass attempts logged.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {securityAlerts.map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>{a.event_type}</span>
                        <span className="text-slate-400 font-normal">{a.created_at}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5 line-clamp-2">{a.details}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== TAB 4: ALERTS & 8 PM DAILY NOTIFICATION ==================== */}
        {activeTab === 'alerts' && (
          <section className="space-y-3.5">
            {report ? (
              <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900">
                      Daily 8:00 PM IST Report Alerts
                    </h2>
                    <p className="text-xs text-slate-500">
                      Target Mobile Number: <strong>{report.notify_phone}</strong>
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-semibold">Mobile Push App (ntfy)</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                      Ready Free
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-semibold">SMS to {report.notify_phone}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-extrabold ${
                        report.sms_configured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {report.sms_configured ? 'Fast2SMS Active' : 'Needs Fast2SMS Key'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-semibold">Secret Push Topic</span>
                    <code className="text-[11px] font-bold text-slate-700">{report.ntfy_topic}</code>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={report.ntfy_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-extrabold border border-emerald-200 transition"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Open Mobile Push Channel</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={triggerTestNotification}
                    disabled={sendingNotify}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <Bell className="w-4 h-4" />
                    <span>{sendingNotify ? 'Sending...' : 'Send Report Alert Now'}</span>
                  </button>
                </div>

                {notifyStatus && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                    {notifyStatus}
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70 text-[11px] text-amber-950 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>How Daily Lock-Screen Alerts Work</span>
                  </div>
                  <p>
                    Install the free <strong>ntfy</strong> app on Android/iPhone and subscribe to topic{' '}
                    <code className="font-bold">{report.ntfy_topic}</code>. Every evening at 8:00 PM IST,
                    you receive a lock-screen summary with today&apos;s count, revenue &amp; errors. Tapping the
                    notification opens this app directly.
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-500">
                Loading notification settings...
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bottom Native Mobile Tab Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-xl border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16 px-2">
          {(
            [
              { id: 'overview', label: 'Overview', icon: LayoutDashboard },
              { id: 'cards', label: 'Cards', icon: CreditCard, badge: report?.cards?.length },
              {
                id: 'servers',
                label: 'Servers',
                icon: Server,
                dot: onlineServerCount === nodeHealthList.length ? 'ok' : 'warn',
              },
              { id: 'alerts', label: '8PM Alert', icon: Bell },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 relative transition ${
                  active ? 'text-emerald-800' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-2'}`} />
                  {'badge' in item && typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-3 px-1.5 py-0.2 rounded-full bg-emerald-700 text-white text-[9px] font-black leading-tight">
                      {item.badge}
                    </span>
                  )}
                  {'dot' in item && (
                    <span
                      className={`absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full ${
                        item.dot === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                  )}
                </div>
                <span className={`text-[10px] ${active ? 'font-black' : 'font-semibold'}`}>
                  {item.label}
                </span>
                {active && (
                  <span className="w-5 h-1 rounded-full bg-emerald-700 absolute bottom-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Slide-Up Card Front/Back Inspector & PDF Modal */}
      {inspectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="pt-2 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  {inspectData?.card?.farmer_name || 'Loading Card Details...'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {inspectData?.card?.farmer_id || ''} • {inspectData?.card?.order_id || ''}
                </p>
              </div>
              <button
                onClick={() => setInspectOpen(false)}
                className="p-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {inspectLoading && (
                <div className="py-12 text-center text-sm font-semibold text-slate-500">
                  Rendering live Front &amp; Back card preview from backend...
                </div>
              )}

              {inspectError && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                  {inspectError}
                </div>
              )}

              {inspectData && (
                <>
                  <div
                    className={`p-3 rounded-2xl border text-xs ${
                      inspectData.card.health_status === 'OK'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : inspectData.card.health_status === 'NO_PHOTO'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    <div className="font-black">
                      Status: {inspectData.card.health_status} ({inspectData.card.issue_origin})
                    </div>
                    <div className="mt-0.5">
                      {inspectData.card.issues.length > 0
                        ? inspectData.card.issues.join(' | ')
                        : 'All fields, address, land records & farmer photo verified OK.'}
                    </div>
                  </div>

                  {inspectData.front_image && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-slate-500 uppercase">
                          Front Preview
                        </div>
                        <img
                          src={inspectData.front_image}
                          alt="Farmer Card Front"
                          className="w-full rounded-2xl border border-slate-200 shadow-sm"
                        />
                      </div>
                      {inspectData.back_image && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold text-slate-500 uppercase">
                            Back Preview
                          </div>
                          <img
                            src={inspectData.back_image}
                            alt="Farmer Card Back"
                            className="w-full rounded-2xl border border-slate-200 shadow-sm"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 text-xs space-y-1.5">
                    <div className="font-extrabold text-slate-800">Server Record Details</div>
                    <div>
                      <strong>Aadhaar:</strong> {inspectData.card.aadhaar} |{' '}
                      <strong>DOB:</strong> {inspectData.card.dob} |{' '}
                      <strong>Phone:</strong> {inspectData.card.phone}
                    </div>
                    <div>
                      <strong>Amount:</strong> ₹{inspectData.card.amount_inr} |{' '}
                      <strong>Payment:</strong> {inspectData.card.payment_group} |{' '}
                      <strong>Tx:</strong> {inspectData.card.tx_id}
                    </div>
                    <div>
                      <strong>Address:</strong> {inspectData.card.address}
                    </div>
                    <div>
                      <strong>Land Records:</strong> {inspectData.card.land_count} row(s)
                    </div>
                  </div>
                </>
              )}
            </div>

            {inspectData && (
              <div className="p-3.5 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-2.5">
                <a
                  href={`${inspectServer}/download_card_file?session_id=${encodeURIComponent(inspectData.card.session_id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Card PDF</span>
                </a>
                <a
                  href={`${inspectServer}/api/admin/card_audit_pdf?session_id=${encodeURIComponent(inspectData.card.session_id)}&key=${encodeURIComponent(adminKey)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm"
                >
                  <FileText className="w-4 h-4" />
                  <span>Audit Sheet PDF</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CardListRow({ card, onSelect }: { card: CardSummary; onSelect: () => void }) {
  const isBook = card.health_status === 'BOOK';
  const isOk = card.health_status === 'OK';
  const isNoPhoto = card.health_status === 'NO_PHOTO';

  const avatarCls = isOk
    ? 'bg-emerald-100 text-emerald-800'
    : isNoPhoto
      ? 'bg-amber-100 text-amber-800'
      : isBook
        ? 'bg-blue-100 text-blue-800'
        : 'bg-rose-100 text-rose-800';

  const badgeCls = isOk
    ? 'bg-emerald-100 text-emerald-800'
    : isNoPhoto
      ? 'bg-amber-100 text-amber-800'
      : isBook
        ? 'bg-blue-100 text-blue-800'
        : 'bg-rose-100 text-rose-800';

  return (
    <button
      onClick={onSelect}
      disabled={!card.session_id}
      className="w-full text-left bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm hover:border-emerald-300 active:scale-[0.99] transition flex items-center gap-3 disabled:opacity-75"
    >
      <div
        className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-black shrink-0 ${avatarCls}`}
      >
        {isBook ? <BookOpen className="w-4 h-4" /> : getInitials(card.farmer_name)}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-sm font-extrabold text-slate-900 truncate max-w-[165px] sm:max-w-xs">
            {card.farmer_name || 'Unknown'}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${badgeCls}`}>
            {card.health_status === 'OK'
              ? 'VALID OK'
              : card.health_status === 'NO_PHOTO'
                ? 'NO PHOTO'
                : card.health_status}
          </span>
        </div>
        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
          ID: {card.farmer_id} • {card.state_code} • {card.time_ist.slice(11, 16) || '--:--'}
        </div>
        {card.issues.length > 0 && !isBook && (
          <div className="text-[11px] font-semibold text-amber-800 mt-0.5 truncate">
            {card.issues[0]}
          </div>
        )}
      </div>

      <div className="text-right shrink-0 flex items-center gap-1.5">
        <div>
          <div className="text-sm font-black text-slate-900 tabular-nums">
            ₹{Math.round(card.amount_inr || 0)}
          </div>
          <div className="text-[10px] font-semibold text-slate-400">{card.payment_group}</div>
        </div>
        {card.session_id && <ChevronRight className="w-4 h-4 text-slate-300" />}
      </div>
    </button>
  );
}
