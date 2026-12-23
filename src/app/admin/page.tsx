'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';

interface BackendNodeConfig {
  id: string;
  name: string;
  role: string;
  url: string;
}

const RENDER2_BULK_PDF_BACKEND = 'https://agristack-extension-qaau.onrender.com';

const BACKEND_NODES: BackendNodeConfig[] = [
  {
    id: 'azure',
    name: 'Azure Primary',
    role: 'Fast Card & Cached Report (<1s)',
    url: 'https://farmer-card-f6fradh5cde3esgq.indiasouthcentral-01.azurewebsites.net',
  },
  {
    id: 'render2',
    name: 'Render Backup 2 (App)',
    role: 'Bulk All-Cards PDF & Backup',
    url: 'https://agristack-extension-qaau.onrender.com',
  },
  {
    id: 'render1',
    name: 'Render Backup 1',
    role: 'Failover Cloud Node',
    url: 'https://agristack-extension.onrender.com',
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
  pdf_url?: string;
}

interface AttemptSummary {
  type: 'BLOCKED' | 'WARNING' | 'ABANDONED' | string;
  farmer_name?: string;
  farmer_id?: string;
  state_code?: string;
  time_ist?: string;
  reasons?: string;
  order_id?: string;
}

interface ReportStats {
  total_paid: number;
  total_amount_inr: number;
  ok_count: number;
  no_photo_count: number;
  faulty_count: number;
  book_count: number;
  backend_error_count: number;
  blocked_count?: number;
  warning_count?: number;
  abandoned_count?: number;
}

interface DailyReportResponse {
  status: string;
  date: string;
  stats: ReportStats;
  cards: CardSummary[];
  attempts?: AttemptSummary[];
  notify_phone?: string;
  ntfy_topic?: string;
  ntfy_url?: string;
}

interface InspectResponse {
  status: string;
  card: CardSummary;
  front_image?: string;
  back_image?: string;
  delivery_mode?: string;
  delivered_at_ist?: string;
  delivered_node?: string;
  download_count?: number;
  pdf_filename?: string;
}

interface ServerHealthState extends BackendNodeConfig {
  status: 'checking' | 'online' | 'degraded' | 'offline' | 'sleeping';
  latency: number | null;
  info: {
    status?: string;
    cashfree_enabled?: boolean;
    harfbuzz_enabled?: boolean;
    front_template_present?: boolean;
  };
}

type ActiveTab = 'overview' | 'cards' | 'servers' | 'alerts';
type CardFilter = 'ALL' | 'ISSUES' | 'OK' | 'BOOK' | 'ATTEMPTS';

function getTodayIST(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

function getYesterdayIST(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
}

function getPrevDateStr(dStr: string): string {
  try {
    const dt = new Date(`${dStr}T00:00:00Z`);
    return new Date(dt.getTime() - 86400000).toISOString().slice(0, 10);
  } catch {
    return getYesterdayIST();
  }
}

function nowTimeISTHHMMSS(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(11, 19);
}

function nowISTClock(): string {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Now';
  }
}

interface AndroidBridgeInterface {
  saveSession?: (phone: string, adminKey: string, ntfyTopic: string) => void;
  clearCredentials?: () => void;
  setNotificationsEnabled?: (enabled: boolean) => void;
  isNotificationsEnabled?: () => boolean;
  finishRefresh?: () => void;
  setSwipeEnabled?: (enabled: boolean) => void;
  downloadPdf?: (url: string, fileName: string) => void;
}

function getAndroidBridge(): AndroidBridgeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { AndroidBridge?: AndroidBridgeInterface }).AndroidBridge;
}

function initials(name?: string): string {
  const parts = String(name || 'FC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function FarmerCardStudioAdminPage() {
  const [hydrated, setHydrated] = useState(false);
  const [adminKey, setAdminKey] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [ntfyTopic, setNtfyTopic] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayIST);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [cardFilter, setCardFilter] = useState<CardFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [prevReport, setPrevReport] = useState<DailyReportResponse | null>(null);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncLabel, setSyncLabel] = useState('Connecting...');
  const [syncState, setSyncState] = useState<'ok' | 'syncing' | 'err'>('syncing');
  const [bannerErr, setBannerErr] = useState('');

  const [serverStates, setServerStates] = useState<ServerHealthState[]>(() =>
    BACKEND_NODES.map((n) => ({
      ...n,
      status: n.id === 'azure' ? 'checking' : 'sleeping',
      latency: null,
      info: {},
    }))
  );
  const [wakingAll, setWakingAll] = useState(false);
  const [autoKeepAlive, setAutoKeepAlive] = useState(true);
  const [lastAutoPingTime, setLastAutoPingTime] = useState('');

  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState('');
  const [inspectLocalCard, setInspectLocalCard] = useState<CardSummary | null>(null);
  const [inspectData, setInspectData] = useState<{
    card: CardSummary;
    server: string;
    front_image?: string;
    back_image?: string;
    delivery_mode?: string;
    delivered_at_ist?: string;
    delivered_node?: string;
    download_count?: number;
    pdf_filename?: string;
  } | null>(null);

  const [webNotifsEnabled, setWebNotifsEnabled] = useState(true);

  const lastAutoTsRef = useRef(0);
  const liveEventSourceRef = useRef<EventSource | null>(null);
  const prevCacheRef = useRef<Record<string, DailyReportResponse>>({});

  // Hydrate persisted session cleanly on mount + register PWA service worker
  useEffect(() => {
    setHydrated(true);
    try {
      const savedKey = localStorage.getItem('fc_admin_key') || '';
      const savedPhone = localStorage.getItem('fc_admin_phone') || '';
      const savedTopic = localStorage.getItem('fc_ntfy_topic') || '';
      const savedNotif = localStorage.getItem('fc_web_notifs') !== '0';
      const savedAutoPing = localStorage.getItem('fc_auto_ping') !== '0';
      const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied';
      if (savedKey) setAdminKey(savedKey);
      if (savedPhone) setPhone(savedPhone);
      if (savedTopic) setNtfyTopic(savedTopic);
      setAutoKeepAlive(savedAutoPing);
      const bridge = getAndroidBridge();
      if (bridge) {
        if (bridge.isNotificationsEnabled) {
          setWebNotifsEnabled(bridge.isNotificationsEnabled());
        }
        if (savedKey && savedTopic && bridge.saveSession) {
          bridge.saveSession(savedPhone, savedKey, savedTopic);
        }
      } else {
        setWebNotifsEnabled(denied ? false : savedNotif);
      }
    } catch {
      // Ignore storage failures
    }

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/admin-sw.js').catch(() => {});
    }
  }, []);

  const handleLogout = useCallback(() => {
    try {
      localStorage.removeItem('fc_admin_key');
    } catch {}
    try {
      getAndroidBridge()?.clearCredentials?.();
    } catch {}
    if (liveEventSourceRef.current) {
      try {
        liveEventSourceRef.current.close();
      } catch {}
      liveEventSourceRef.current = null;
    }
    setAdminKey('');
    setPassword('');
    setReport(null);
    setBannerErr('');
  }, []);

  const fetchAdminJson = useCallback(
    async (
      path: string,
      keyOverride: string,
      opts: { timeoutMs?: number; tryNextOn404?: boolean; checkNonEmpty?: boolean } = {}
    ) => {
      const targets = [BACKEND_NODES[0].url, BACKEND_NODES[2].url, BACKEND_NODES[1].url];
      const sep = path.includes('?') ? '&' : '?';
      let lastErr = new Error('Servers unreachable');
      let emptyCandidate: { data: unknown; server: string } | null = null;

      for (const base of targets) {
        try {
          const ctrl = new AbortController();
          const tm = setTimeout(() => ctrl.abort(), opts.timeoutMs || 15000);
          const res = await fetch(`${base}${path}${sep}_ts=${Date.now()}`, {
            headers: { 'X-Admin-Key': keyOverride },
            cache: 'no-store',
            signal: ctrl.signal,
          });
          clearTimeout(tm);
          if (res.status === 403) throw new Error('AUTH_EXPIRED');
          if (res.status === 404 && opts.tryNextOn404) {
            lastErr = new Error('Record not found');
            continue;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (
            opts.checkNonEmpty &&
            Array.isArray(json.cards) &&
            json.cards.length === 0 &&
            base !== BACKEND_NODES[1].url
          ) {
            emptyCandidate = { data: json, server: base };
            continue;
          }
          return { data: json, server: base };
        } catch (e) {
          if (e instanceof Error && e.message === 'AUTH_EXPIRED') throw e;
          lastErr = e instanceof Error ? e : new Error('Request failed');
        }
      }
      if (emptyCandidate) {
        return emptyCandidate;
      }
      throw lastErr;
    },
    []
  );

  const pingSingleNode = useCallback(async (node: BackendNodeConfig) => {
    const t0 = performance.now();
    setServerStates((prev) =>
      prev.map((s) => (s.id === node.id ? { ...s, status: 'checking' } : s))
    );
    const attemptPing = async (waitMs: number) => {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), waitMs);
      try {
        const res = await fetch(`${node.url}/health?_t=${Date.now()}`, {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        clearTimeout(tm);
        const ms = Math.round(performance.now() - t0);
        const info = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return { res, ms, info };
      } catch (err) {
        clearTimeout(tm);
        throw err;
      }
    };
    try {
      let out;
      try {
        out = await attemptPing(18000);
      } catch {
        // Retry once after brief pause before marking offline (handles transient cold wakes/mobile drops)
        await new Promise((r) => setTimeout(r, 1500));
        out = await attemptPing(25000);
      }
      setServerStates((prev) =>
        prev.map((s) =>
          s.id === node.id
            ? {
                ...node,
                status: out.res.ok && out.info.status === 'online' ? 'online' : 'degraded',
                latency: out.ms,
                info: out.info,
              }
            : s
        )
      );
    } catch {
      setServerStates((prev) =>
        prev.map((s) =>
          s.id === node.id ? { ...node, status: 'offline', latency: null, info: {} } : s
        )
      );
    }
  }, []);

  const pingAllServers = useCallback(async () => {
    await Promise.all(BACKEND_NODES.map((n) => pingSingleNode(n)));
  }, [pingSingleNode]);

  const loadReport = useCallback(
    async (dateStr: string, keyOverride: string) => {
      if (!keyOverride) return;
      setSyncing(true);
      setSyncState('syncing');
      setSyncLabel('Syncing latest...');
      setBannerErr('');

      try {
        const { data, server } = await fetchAdminJson(
          `/api/admin/daily_report?date=${encodeURIComponent(dateStr)}&key=${encodeURIComponent(keyOverride)}`,
          keyOverride,
          { timeoutMs: 25000 }
        );
        const rep = data as DailyReportResponse;
        setReport(rep);
        const prevD = getPrevDateStr(dateStr);
        if (prevCacheRef.current[prevD]) {
          setPrevReport(prevCacheRef.current[prevD]);
        } else {
          fetchAdminJson(
            `/api/admin/daily_report?date=${encodeURIComponent(prevD)}&key=${encodeURIComponent(keyOverride)}`,
            keyOverride
          )
            .then(({ data: pData }) => {
              const pRep = pData as DailyReportResponse;
              prevCacheRef.current[prevD] = pRep;
              setPrevReport(pRep);
            })
            .catch(() => {});
        }
        if (rep.ntfy_topic) {
          setNtfyTopic(rep.ntfy_topic);
          try {
            localStorage.setItem('fc_ntfy_topic', rep.ntfy_topic);
          } catch {}
          try {
            getAndroidBridge()?.saveSession?.(phone, keyOverride, rep.ntfy_topic);
          } catch {}
        }
        lastAutoTsRef.current = Date.now();
        const srvLabel = server.includes('azure')
          ? 'Fast Sync'
          : server.includes('qaau')
          ? 'Render 2'
          : 'Render 1';
        setSyncState('ok');
        setSyncLabel(`Synced ${nowISTClock()} (${srvLabel})`);
      } catch (e) {
        if (e instanceof Error && e.message === 'AUTH_EXPIRED') {
          handleLogout();
          return;
        }
        setSyncState('err');
        setSyncLabel('Sync paused — tap Refresh');
        setBannerErr(e instanceof Error ? e.message : 'Could not load report');
      } finally {
        setSyncing(false);
        try {
          getAndroidBridge()?.finishRefresh?.();
        } catch {}
      }
    },
    [fetchAdminJson, handleLogout]
  );

  const refreshAll = useCallback(async () => {
    if (!adminKey) return;
    // Ultra-lightweight: load cached Azure report & ping Azure only; keep Render asleep until needed!
    await Promise.all([loadReport(selectedDate, adminKey), pingSingleNode(BACKEND_NODES[0])]);
  }, [adminKey, selectedDate, loadReport, pingSingleNode]);

  // Initial fetch + reload when date changes
  useEffect(() => {
    setSelectedHour(null);
    setHoveredHour(null);
    if (!hydrated || !adminKey) return;
    loadReport(selectedDate, adminKey);
  }, [hydrated, adminKey, selectedDate, loadReport]);

  useEffect(() => {
    if (!hydrated || !adminKey) return;
    if (autoKeepAlive) {
      let active = true;
      const runKeepAlive = async () => {
        if (!active) return;
        await pingAllServers();
        if (active) setLastAutoPingTime(nowISTClock());
      };
      runKeepAlive();
      const iv = setInterval(runKeepAlive, 60000);
      return () => {
        active = false;
        clearInterval(iv);
      };
    }
    pingSingleNode(BACKEND_NODES[0]);
  }, [hydrated, adminKey, autoKeepAlive, pingAllServers, pingSingleNode]);

  // Auto-resume sync on tab visibility / focus / pageshow (60s cooldown, zero Render wakeups)
  useEffect(() => {
    if (!adminKey) return;
    const triggerResume = () => {
      if (Date.now() - lastAutoTsRef.current > 60000) {
        loadReport(selectedDate, adminKey);
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') triggerResume();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', triggerResume);
    window.addEventListener('pageshow', triggerResume);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', triggerResume);
      window.removeEventListener('pageshow', triggerResume);
    };
  }, [adminKey, refreshAll]);

  // Native Android WebView bridge handlers (swipe refresh, hardware back, resume sync)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as {
      triggerNativeRefresh?: () => void;
      triggerAutoResumeSync?: () => void;
      handleAndroidBack?: () => boolean;
    };
    w.triggerNativeRefresh = () => {
      refreshAll();
    };
    w.triggerAutoResumeSync = () => {
      if (adminKey && Date.now() - lastAutoTsRef.current > 30000) {
        loadReport(selectedDate, adminKey);
      }
    };
    w.handleAndroidBack = () => {
      if (inspectOpen) {
        setInspectOpen(false);
        return true;
      }
      return false;
    };
    try {
      getAndroidBridge()?.setSwipeEnabled?.(!inspectOpen);
    } catch {}
  }, [adminKey, selectedDate, inspectOpen, refreshAll, loadReport]);

  // Live SSE notifications from ntfy.sh while dashboard is open
  useEffect(() => {
    if (!adminKey || !ntfyTopic || typeof window === 'undefined' || !('EventSource' in window)) {
      return;
    }
    if (liveEventSourceRef.current) {
      try {
        liveEventSourceRef.current.close();
      } catch {}
    }
    const es = new EventSource(`https://ntfy.sh/${encodeURIComponent(ntfyTopic)}/sse`);
    liveEventSourceRef.current = es;
    es.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data || '{}');
        if (payload.event !== 'message') return;
        const title = payload.title || '🌾 Farmer Card Live Update';
        const body = payload.message || 'New card activity detected';
        if (
          webNotifsEnabled &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification(title, { body, icon: '/extension/icons/icon128.png' });
        }
        if (selectedDate === getTodayIST()) {
          refreshAll();
        }
      } catch {}
    };
    return () => {
      try {
        es.close();
      } catch {}
    };
  }, [adminKey, ntfyTopic, webNotifsEnabled, selectedDate, refreshAll]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);

    let loggedIn = false;
    let lastErr = 'Server unreachable';
    const loginTargets = [BACKEND_NODES[0].url, BACKEND_NODES[1].url, BACKEND_NODES[2].url];

    for (const base of loginTargets) {
      try {
        const ctrl = new AbortController();
        const tm = setTimeout(() => ctrl.abort(), 15000);
        const res = await fetch(`${base}/api/admin/mobile_login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: phone.trim(), password: password.trim() }),
          signal: ctrl.signal,
        });
        clearTimeout(tm);
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          lastErr = data.error || 'Wrong mobile number or password';
          loggedIn = false;
          break;
        }
        if (res.ok && data.admin_key) {
          const nextPhone = data.phone || phone.trim();
          const nextTopic = data.ntfy_topic || '';
          try {
            localStorage.setItem('fc_admin_key', data.admin_key);
            localStorage.setItem('fc_admin_phone', nextPhone);
            if (nextTopic) localStorage.setItem('fc_ntfy_topic', nextTopic);
          } catch {}
          setPhone(nextPhone);
          setNtfyTopic(nextTopic);
          setAdminKey(data.admin_key);
          try {
            getAndroidBridge()?.saveSession?.(nextPhone, data.admin_key, nextTopic);
          } catch {}
          loggedIn = true;
          break;
        }
      } catch {
        lastErr = 'Server unreachable — please retry';
      }
    }

    setLoginBusy(false);
    if (!loggedIn) {
      setLoginError(lastErr);
    }
  };

  const triggerPdfDownload = (url: string) => {
    const bridge = getAndroidBridge();
    if (bridge?.downloadPdf) {
      const ts = new Date().toISOString().slice(0, 10);
      const isAudit = url.includes('audit');
      const fileName = isAudit ? `Farmer_Audit_${ts}.pdf` : `Farmer_Card_${ts}.pdf`;
      bridge.downloadPdf(url, fileName);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openCardInspect = async (cardKey: string) => {
    const cards = report?.cards || [];
    const local = cards.find((c) => c.session_id === cardKey || c.order_id === cardKey) || null;
    setInspectLocalCard(local);
    setInspectData(null);
    setInspectError('');
    setInspectOpen(true);

    if (local && !local.session_id) {
      setInspectLoading(false);
      return;
    }

    setInspectLoading(true);
    try {
      const { data, server } = await fetchAdminJson(
        `/api/admin/card_inspect?session_id=${encodeURIComponent(cardKey)}&key=${encodeURIComponent(adminKey)}`,
        adminKey,
        { tryNextOn404: true, timeoutMs: 20000 }
      );
      const parsed = data as InspectResponse;
      setInspectData({
        card: parsed.card,
        server,
        front_image: parsed.front_image,
        back_image: parsed.back_image,
        delivery_mode: parsed.delivery_mode,
        delivered_at_ist: parsed.delivered_at_ist,
        delivered_node: parsed.delivered_node,
        download_count: parsed.download_count,
        pdf_filename: parsed.pdf_filename,
      });
    } catch (e) {
      setInspectError(e instanceof Error ? e.message : 'Timeout');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleWakeAll = async () => {
    setWakingAll(true);
    await Promise.all([loadReport(selectedDate, adminKey), pingAllServers()]);
    setLastAutoPingTime(nowISTClock());
    setWakingAll(false);
  };

  const handleToggleAutoPing = () => {
    const next = !autoKeepAlive;
    setAutoKeepAlive(next);
    try {
      localStorage.setItem('fc_auto_ping', next ? '1' : '0');
    } catch {}
    if (next) {
      pingAllServers().then(() => setLastAutoPingTime(nowISTClock()));
    }
  };

  const handleToggleNotifs = async () => {
    if (!webNotifsEnabled && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'denied') {
          alert('Please allow notifications in your browser settings to receive live alerts.');
          setWebNotifsEnabled(false);
          return;
        }
      } catch {}
    }
    const next = !webNotifsEnabled;
    setWebNotifsEnabled(next);
    try {
      localStorage.setItem('fc_web_notifs', next ? '1' : '0');
    } catch {}
    try {
      getAndroidBridge()?.setNotificationsEnabled?.(next);
    } catch {}
  };

  const handleSendTestAlert = async () => {
    const st = report?.stats;
    const msg = `Total Paid: ${st?.total_paid || 0} (₹${Math.round(st?.total_amount_inr || 0)}) • Valid OK: ${st?.ok_count || 0} • Issues: ${(st?.no_photo_count || 0) + (st?.faulty_count || 0)}`;
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {}
      }
      if (Notification.permission === 'granted') {
        new Notification('🌾 Farmer Card Live Update', {
          body: msg,
          icon: '/extension/icons/icon128.png',
        });
        return;
      }
    }
    alert(msg);
  };

  const stats = report?.stats;
  const cards = useMemo(() => report?.cards || [], [report]);
  const attempts = useMemo(() => report?.attempts || [], [report]);
  const issTotal = (stats?.no_photo_count || 0) + (stats?.faulty_count || 0);
  const denom = Math.max(1, stats?.total_paid || 0);
  const okPct = Math.round(((stats?.ok_count || 0) / denom) * 100);
  const npPct = Math.round(((stats?.no_photo_count || 0) / denom) * 100);
  const flPct = Math.round(((stats?.faulty_count || 0) / denom) * 100);
  const cardOnly = Math.max(0, (stats?.total_paid || 0) - (stats?.book_count || 0));

  const hourlyBars = useMemo(() => {
    const counts = new Array(24).fill(0);
    const amounts = new Array(24).fill(0);
    cards.forEach((c) => {
      const m = String(c.time_ist || '').match(/\s(\d{2}):/);
      if (m) {
        const h = parseInt(m[1], 10);
        if (h >= 0 && h < 24) {
          counts[h]++;
          amounts[h] += Number(c.amount_inr || 0);
        }
      }
    });
    const yCounts = new Array(24).fill(0);
    const yAmounts = new Array(24).fill(0);
    (prevReport?.cards || []).forEach((c) => {
      const m = String(c.time_ist || '').match(/\s(\d{2}):/);
      if (m) {
        const h = parseInt(m[1], 10);
        if (h >= 0 && h < 24) {
          yCounts[h]++;
          yAmounts[h] += Number(c.amount_inr || 0);
        }
      }
    });
    const hours = [];
    for (let h = 6; h <= 23; h++) hours.push(h);
    const maxB = Math.max(1, ...hours.map((h) => Math.max(counts[h], yCounts[h])));
    return hours.map((h) => ({
      hour: h,
      count: counts[h],
      amount: Math.round(amounts[h]),
      pct: counts[h] > 0 ? Math.max(18, Math.round((counts[h] / maxB) * 100)) : 12,
      yCount: yCounts[h],
      yAmount: Math.round(yAmounts[h]),
      yPct: yCounts[h] > 0 ? Math.max(14, Math.round((yCounts[h] / maxB) * 100)) : 0,
    }));
  }, [cards, prevReport]);

  const paceCompare = useMemo(() => {
    const isToday = selectedDate === getTodayIST();
    const cutoff = isToday ? nowTimeISTHHMMSS() : '23:59:59';
    const curCards = isToday
      ? cards.filter((c) => String(c.time_ist || '').slice(11, 19) <= cutoff)
      : cards;
    const prevCardsAll = prevReport?.cards || [];
    const prevByNow = prevCardsAll.filter((c) => {
      const t = String(c.time_ist || '').slice(11, 19);
      return t && t <= cutoff;
    });
    const curCount = curCards.length;
    const curAmt = Math.round(curCards.reduce((s, c) => s + Number(c.amount_inr || 0), 0));
    const prevCount = prevByNow.length;
    const prevAmt = Math.round(prevByNow.reduce((s, c) => s + Number(c.amount_inr || 0), 0));
    const prevFullCount = prevCardsAll.length;
    const prevFullAmt = Math.round(prevCardsAll.reduce((s, c) => s + Number(c.amount_inr || 0), 0));
    return {
      isToday,
      cutoffLabel: isToday ? nowISTClock() : 'Full Day',
      curCount,
      curAmt,
      prevCount,
      prevAmt,
      prevFullCount,
      prevFullAmt,
      diffCount: curCount - prevCount,
      diffAmt: curAmt - prevAmt,
      hasPrev: Boolean(prevReport),
    };
  }, [cards, prevReport, selectedDate]);

  const formatHourShort = (h: number) => {
    const hr = h % 24;
    if (hr === 0) return '12 AM';
    if (hr < 12) return `${hr} AM`;
    if (hr === 12) return '12 PM';
    return `${hr - 12} PM`;
  };

  const activeHourInfo = useMemo(() => {
    const targetH = hoveredHour !== null ? hoveredHour : selectedHour;
    if (targetH !== null) {
      return hourlyBars.find((b) => b.hour === targetH) || null;
    }
    let peak: (typeof hourlyBars)[number] | null = null;
    for (const b of hourlyBars) {
      if (b.count > 0 && (!peak || b.count > peak.count)) peak = b;
    }
    return peak;
  }, [hourlyBars, selectedHour, hoveredHour]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((c) => {
      if (cardFilter === 'ISSUES' && c.health_status !== 'FAULTY' && c.health_status !== 'NO_PHOTO')
        return false;
      if (cardFilter === 'OK' && c.health_status !== 'OK') return false;
      if (cardFilter === 'BOOK' && c.health_status !== 'BOOK') return false;
      if (!q) return true;
      return [c.farmer_name, c.farmer_id, c.aadhaar, c.phone, c.order_id, c.tx_id].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [cards, cardFilter, searchQuery]);

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts.filter((a) => {
      if (!q) return true;
      return [a.farmer_name, a.farmer_id, a.reasons, a.order_id].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [attempts, searchQuery]);

  const jumpToFilter = (f: CardFilter) => {
    setCardFilter(f);
    setActiveTab('cards');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchTab = (t: ActiveTab) => {
    setActiveTab(t);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderCardRow = (c: CardSummary) => {
    const hs = c.health_status;
    const avCls =
      hs === 'OK' ? 'av-ok' : hs === 'NO_PHOTO' ? 'av-np' : hs === 'BOOK' ? 'av-bk' : 'av-fl';
    const bCls =
      hs === 'OK' ? 'b-ok' : hs === 'NO_PHOTO' ? 'b-np' : hs === 'BOOK' ? 'b-bk' : 'b-fl';
    const bLbl = hs === 'OK' ? 'VALID OK' : hs === 'NO_PHOTO' ? 'NO PHOTO' : hs;
    const avTxt = hs === 'BOOK' ? '📖' : initials(c.farmer_name);
    const timeShort = String(c.time_ist || '').slice(11, 16) || '--:--';
    const cardKey = c.session_id || c.order_id || '';

    return (
      <button
        key={cardKey + timeShort}
        className="card-item"
        type="button"
        onClick={() => openCardInspect(cardKey)}
      >
        <div className={`c-avatar ${avCls}`}>{avTxt}</div>
        <div className="c-mid">
          <div className="c-row1">
            <span className="c-name">{c.farmer_name || 'Unknown'}</span>
            <span className={`badge ${bCls}`}>{bLbl}</span>
          </div>
          <div className="c-meta">
            ID: {c.farmer_id} • {c.state_code} • {timeShort}
          </div>
          {c.issues && c.issues.length > 0 && hs !== 'BOOK' && (
            <div className="c-issue">{c.issues[0]}</div>
          )}
        </div>
        <div className="c-right">
          <div className="c-amt tabular">₹{Math.round(c.amount_inr || 0)}</div>
          <div className="c-pay">{c.payment_group || 'UPI'}</div>
        </div>
      </button>
    );
  };

  if (!hydrated) {
    return <div className="studio-root" style={{ minHeight: '100vh', background: '#FDFBF7' }} />;
  }

  return (
    <div className="studio-root">
      <style jsx global>{`
        :root {
          --bg-cream: #FDFBF7;
          --surface: #FFFFFF;
          --cocoa: #3D342F;
          --cocoa-muted: #84776F;
          --mint-bg: #E6FAF0;
          --mint-text: #047857;
          --mint-accent: #10B981;
          --butter-bg: #FEF5D4;
          --butter-text: #B45309;
          --rose-bg: #FFEBF0;
          --rose-text: #BE123C;
          --sky-bg: #E8F2FF;
          --sky-text: #1D4ED8;
          --lavender-bg: #F3EFFF;
          --lavender-text: #6D28D9;
          --shadow-soft: 0 10px 28px rgba(130, 110, 95, 0.08);
          --shadow-card: 0 6px 18px rgba(130, 110, 95, 0.06);
          --border-soft: 1px solid rgba(130, 110, 95, 0.09);
        }
        .studio-root,
        .studio-root * {
          box-sizing: border-box;
          -webkit-tap-highlight-color: transparent;
          font-family: 'Nunito', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        .studio-root {
          min-height: 100vh;
          background: var(--bg-cream);
          color: var(--cocoa);
          padding-bottom: 98px;
        }
        .studio-shell {
          max-width: 680px;
          margin: 0 auto;
        }
        .tabular {
          font-variant-numeric: tabular-nums;
        }
        .login-screen {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: 24px 20px;
          background: radial-gradient(circle at 15% 15%, #FFEBF0 0%, transparent 45%),
            radial-gradient(circle at 85% 20%, #E6FAF0 0%, transparent 50%),
            radial-gradient(circle at 50% 90%, #FEF5D4 0%, transparent 50%),
            #FDFBF7;
        }
        .login-card {
          background: rgba(255, 255, 255, 0.94);
          backdrop-filter: blur(18px);
          border-radius: 34px;
          padding: 28px 22px;
          box-shadow: 0 18px 45px rgba(120, 100, 90, 0.12);
          border: 1.5px solid rgba(255, 255, 255, 0.85);
          max-width: 410px;
          width: 100%;
          margin: 0 auto;
        }
        .mascot-wrap {
          width: 82px;
          height: 82px;
          border-radius: 28px;
          background: linear-gradient(135deg, #D1FAE5 0%, #FEF3C7 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 14px;
          box-shadow: 0 8px 20px rgba(16, 185, 129, 0.18);
          animation: floaty 3s ease-in-out infinite;
        }
        @keyframes floaty {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
        .login-title {
          text-align: center;
          font-size: 22px;
          font-weight: 900;
          margin: 0;
          letter-spacing: -0.3px;
        }
        .login-sub {
          text-align: center;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--cocoa-muted);
          margin: 4px 0 20px;
        }
        .field-lbl {
          display: block;
          font-size: 12px;
          font-weight: 800;
          color: var(--cocoa);
          margin-bottom: 6px;
          padding-left: 4px;
        }
        .input-box {
          width: 100%;
          border: 1.5px solid #EAE2DA;
          background: #FAF7F2;
          border-radius: 18px;
          padding: 13px 15px;
          font-size: 14.5px;
          font-weight: 700;
          color: var(--cocoa);
          outline: none;
          transition: border-color 0.2s, background 0.2s;
        }
        .input-box:focus {
          border-color: #10B981;
          background: #FFFFFF;
        }
        .pwd-wrap { position: relative; }
        .pwd-toggle {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: #EFE9E2;
          color: var(--cocoa);
          font-size: 11px;
          font-weight: 800;
          padding: 5px 10px;
          border-radius: 10px;
          cursor: pointer;
        }
        .btn-cute-primary {
          width: 100%;
          border: none;
          border-radius: 20px;
          padding: 15px;
          font-size: 15px;
          font-weight: 900;
          color: #FFFFFF;
          background: linear-gradient(135deg, #059669 0%, #10B981 100%);
          box-shadow: 0 10px 24px rgba(16, 185, 129, 0.28);
          cursor: pointer;
          transition: transform 0.14s;
        }
        .btn-cute-primary:active { transform: scale(0.97); }
        .btn-cute-primary:disabled { opacity: 0.65; }
        .err-pill {
          background: var(--rose-bg);
          color: var(--rose-text);
          padding: 10px 14px;
          border-radius: 16px;
          font-size: 12px;
          font-weight: 800;
          margin-bottom: 14px;
          text-align: center;
        }
        .app-header {
          position: sticky;
          top: 0;
          z-index: 30;
          background: rgba(253, 251, 247, 0.9);
          backdrop-filter: blur(16px);
          padding: 14px 16px 10px;
          border-bottom: 1px solid rgba(130, 110, 95, 0.08);
        }
        .hdr-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .greet-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .avatar-cute {
          width: 42px;
          height: 42px;
          border-radius: 16px;
          background: linear-gradient(135deg, #A7F3D0 0%, #FDE68A 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          box-shadow: 0 4px 12px rgba(16, 185, 129, 0.15);
          flex-shrink: 0;
        }
        .hdr-title {
          font-size: 16px;
          font-weight: 900;
          margin: 0;
          line-height: 1.2;
        }
        .sync-line {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 700;
          color: var(--cocoa-muted);
          margin-top: 2px;
        }
        .dot-pulse {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
          display: inline-block;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.22);
        }
        .dot-pulse.syncing { background: #F59E0B; animation: pulse 0.9s infinite; }
        .dot-pulse.err { background: #E11D48; }
        @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
        .hdr-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .pill-btn {
          border: none;
          background: #FFFFFF;
          color: var(--cocoa);
          border-radius: 16px;
          padding: 8px 12px;
          font-size: 12px;
          font-weight: 800;
          box-shadow: var(--shadow-card);
          border: var(--border-soft);
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
        }
        .pill-btn:active { transform: scale(0.95); }
        .pill-btn.mint { background: var(--mint-bg); color: var(--mint-text); }
        .spin { display: inline-block; animation: spin 0.9s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .date-strip {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 11px;
          overflow-x: auto;
          padding-bottom: 2px;
          scrollbar-width: none;
        }
        .date-strip::-webkit-scrollbar { display: none; }
        .chip {
          border: none;
          background: #FFFFFF;
          color: var(--cocoa-muted);
          border-radius: 999px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 800;
          border: var(--border-soft);
          white-space: nowrap;
          cursor: pointer;
        }
        .chip.active {
          background: var(--cocoa);
          color: #FFFFFF;
          box-shadow: 0 4px 12px rgba(61, 52, 47, 0.18);
        }
        .chip-date-input {
          background: #FFFFFF;
          color: var(--cocoa);
          border: var(--border-soft);
          border-radius: 999px;
          padding: 5px 11px;
          font-size: 11.5px;
          font-weight: 800;
          outline: none;
        }
        .chip-all-pdf {
          margin-left: auto;
          background: var(--butter-bg);
          color: var(--butter-text);
          border: 1px solid rgba(245, 158, 11, 0.25);
          border-radius: 999px;
          padding: 7px 13px;
          font-size: 11.5px;
          font-weight: 900;
          white-space: nowrap;
          cursor: pointer;
        }
        .main-wrap {
          padding: 14px 16px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .hero-card {
          border-radius: 30px;
          padding: 20px;
          background: linear-gradient(135deg, #D1FAE5 0%, #E6F6EC 45%, #FEF3C7 100%);
          box-shadow: 0 14px 32px rgba(16, 185, 129, 0.14);
          border: 1.5px solid rgba(255, 255, 255, 0.9);
          position: relative;
          overflow: hidden;
        }
        .hero-tag {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          background: rgba(255, 255, 255, 0.8);
          color: var(--mint-text);
          padding: 5px 11px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 900;
        }
        .hero-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
        }
        .hero-amount {
          font-size: 38px;
          font-weight: 900;
          color: #064E3B;
          margin: 10px 0 2px;
          line-height: 1;
          letter-spacing: -1px;
        }
        .hero-sub {
          font-size: 12.5px;
          font-weight: 800;
          color: #065F46;
          opacity: 0.85;
        }
        .hero-go-btn {
          border: none;
          background: #FFFFFF;
          color: #064E3B;
          border-radius: 18px;
          padding: 10px 14px;
          font-size: 12px;
          font-weight: 900;
          box-shadow: 0 6px 16px rgba(6, 78, 59, 0.12);
          cursor: pointer;
        }
        .prog-wrap {
          margin-top: 16px;
          background: rgba(255, 255, 255, 0.72);
          border-radius: 18px;
          padding: 10px 12px;
        }
        .prog-labels {
          display: flex;
          justify-content: space-between;
          font-size: 11px;
          font-weight: 800;
          color: #065F46;
          margin-bottom: 6px;
        }
        .prog-track {
          height: 10px;
          border-radius: 999px;
          background: rgba(6, 78, 59, 0.1);
          overflow: hidden;
          display: flex;
        }
        .prog-ok { background: #10B981; height: 100%; transition: width 0.3s; }
        .prog-np { background: #F59E0B; height: 100%; transition: width 0.3s; }
        .prog-fl { background: #F43F5E; height: 100%; transition: width 0.3s; }
        .bento-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 11px;
        }
        .bento-tile {
          border: none;
          text-align: left;
          border-radius: 26px;
          padding: 15px;
          box-shadow: var(--shadow-card);
          border: 1.5px solid rgba(255, 255, 255, 0.9);
          cursor: pointer;
          transition: transform 0.14s;
        }
        .bento-tile:active { transform: scale(0.97); }
        .bento-mint { background: var(--mint-bg); }
        .bento-butter { background: var(--butter-bg); }
        .bento-rose { background: var(--rose-bg); }
        .bento-sky { background: var(--sky-bg); }
        .bento-icon {
          width: 34px;
          height: 34px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.85);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          margin-bottom: 8px;
        }
        .bento-label { font-size: 11.5px; font-weight: 800; color: var(--cocoa-muted); }
        .bento-val { font-size: 24px; font-weight: 900; color: var(--cocoa); line-height: 1.15; margin-top: 2px; }
        .bento-foot { font-size: 11px; font-weight: 800; margin-top: 4px; opacity: 0.85; }
        .cozy-card {
          background: var(--surface);
          border-radius: 26px;
          padding: 16px;
          box-shadow: var(--shadow-soft);
          border: var(--border-soft);
        }
        .sec-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .sec-title { font-size: 13.5px; font-weight: 900; margin: 0; }
        .sec-link {
          border: none;
          background: none;
          color: var(--mint-text);
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
        }
        .bars-wrap {
          display: flex;
          align-items: flex-end;
          gap: 3px;
          height: 84px;
          padding-top: 18px;
          overflow: visible;
        }
        .bar-col {
          position: relative;
          flex: 1;
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          align-items: center;
          gap: 3px;
          border: none;
          background: transparent;
          padding: 0;
          cursor: pointer;
          outline: none;
        }
        .bar-pair {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          gap: 2px;
        }
        .bar-cnt {
          font-size: 9px;
          font-weight: 900;
          color: var(--mint-text);
          line-height: 1;
        }
        .bar-fill {
          flex: 1;
          min-width: 5px;
          border-radius: 5px;
          background: #D1FAE5;
          transition: height 0.25s, transform 0.15s, background 0.15s;
        }
        .bar-fill.has { background: linear-gradient(180deg, #10B981 0%, #34D399 100%); }
        .bar-fill-yest {
          width: 34%;
          min-width: 3px;
          border-radius: 4px;
          background: #D6D3D1;
          transition: height 0.25s;
        }
        .bar-col.selected .bar-fill {
          background: linear-gradient(180deg, #064E3B 0%, #047857 100%);
          box-shadow: 0 0 0 2px #A7F3D0;
          transform: scaleY(1.04);
        }
        .bar-col.selected .bar-cnt {
          color: #064E3B;
          font-size: 10px;
        }
        .bar-tooltip {
          display: none;
          position: absolute;
          bottom: calc(100% + 4px);
          left: 50%;
          transform: translateX(-50%);
          background: var(--cocoa);
          color: #FFFFFF;
          font-size: 10px;
          font-weight: 800;
          padding: 4px 8px;
          border-radius: 8px;
          white-space: nowrap;
          z-index: 25;
          pointer-events: none;
          box-shadow: 0 6px 14px rgba(0, 0, 0, 0.18);
        }
        @media (hover: hover) {
          .bar-col:hover .bar-tooltip {
            display: block;
          }
        }
        .hour-detail-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 6px;
          background: #F4FAF6;
          border: 1px solid #D1FAE5;
          border-radius: 14px;
          padding: 8px 12px;
          margin-bottom: 6px;
          font-size: 11.5px;
          font-weight: 800;
        }
        .pace-card {
          background: #FFFFFF;
          border-radius: 26px;
          padding: 14px 16px;
          box-shadow: var(--shadow-soft);
          border: var(--border-soft);
          margin-top: 13px;
        }
        .pace-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-top: 9px;
        }
        .pace-box {
          background: #FAF7F2;
          border-radius: 18px;
          padding: 10px 12px;
        }
        .pace-box.today {
          background: #EDF9F3;
        }
        .bar-axis {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          font-weight: 800;
          color: var(--cocoa-muted);
          margin-top: 6px;
        }
        .srv-mini-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
        }
        .srv-mini {
          border-radius: 18px;
          padding: 10px;
          background: #FAF7F2;
          border: var(--border-soft);
          text-align: left;
          cursor: pointer;
        }
        .srv-mini.ok { background: var(--mint-bg); }
        .srv-mini.bad { background: var(--rose-bg); }
        .srv-mini-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 10px;
          font-weight: 900;
        }
        .srv-mini-name {
          font-size: 11px;
          font-weight: 900;
          margin-top: 5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .search-box {
          width: 100%;
          background: #FFFFFF;
          border: var(--border-soft);
          border-radius: 20px;
          padding: 13px 16px;
          font-size: 13.5px;
          font-weight: 700;
          color: var(--cocoa);
          box-shadow: var(--shadow-card);
          outline: none;
        }
        .search-box:focus { border-color: #10B981; }
        .card-item {
          width: 100%;
          border: none;
          text-align: left;
          background: #FFFFFF;
          border-radius: 24px;
          padding: 13px 14px;
          box-shadow: var(--shadow-card);
          border: var(--border-soft);
          display: flex;
          align-items: center;
          gap: 12px;
          cursor: pointer;
          transition: transform 0.12s;
        }
        .card-item:active { transform: scale(0.985); }
        .c-avatar {
          width: 44px;
          height: 44px;
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 13.5px;
          font-weight: 900;
          flex-shrink: 0;
        }
        .av-ok { background: var(--mint-bg); color: var(--mint-text); }
        .av-np { background: var(--butter-bg); color: var(--butter-text); }
        .av-fl { background: var(--rose-bg); color: var(--rose-text); }
        .av-bk { background: var(--sky-bg); color: var(--sky-text); }
        .c-mid { flex: 1; min-width: 0; }
        .c-row1 { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .c-name {
          font-size: 14px;
          font-weight: 900;
          color: var(--cocoa);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 240px;
        }
        .badge { padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 900; }
        .b-ok { background: var(--mint-bg); color: var(--mint-text); }
        .b-np { background: var(--butter-bg); color: var(--butter-text); }
        .b-fl { background: var(--rose-bg); color: var(--rose-text); }
        .b-bk { background: var(--sky-bg); color: var(--sky-text); }
        .c-meta {
          font-size: 11px;
          font-weight: 700;
          color: var(--cocoa-muted);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .c-issue {
          font-size: 11px;
          font-weight: 800;
          color: var(--butter-text);
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .c-right { text-align: right; flex-shrink: 0; }
        .c-amt { font-size: 14px; font-weight: 900; color: var(--cocoa); }
        .c-pay { font-size: 10px; font-weight: 800; color: var(--cocoa-muted); }
        .srv-card {
          background: #FFFFFF;
          border-radius: 26px;
          padding: 16px;
          box-shadow: var(--shadow-soft);
          border: var(--border-soft);
        }
        .srv-stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
          background: #FAF7F2;
          border-radius: 18px;
          padding: 10px;
          margin-top: 10px;
          font-size: 11.5px;
        }
        .bottom-dock {
          position: fixed;
          bottom: 12px;
          left: 14px;
          right: 14px;
          max-width: 560px;
          margin: 0 auto;
          background: rgba(255, 255, 255, 0.94);
          backdrop-filter: blur(20px);
          border-radius: 30px;
          padding: 7px 10px;
          box-shadow: 0 12px 35px rgba(80, 65, 55, 0.14);
          border: 1.5px solid rgba(255, 255, 255, 0.95);
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 4px;
          z-index: 40;
        }
        .dock-btn {
          border: none;
          background: transparent;
          border-radius: 22px;
          padding: 8px 4px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          color: var(--cocoa-muted);
          font-size: 10.5px;
          font-weight: 800;
          cursor: pointer;
          position: relative;
          transition: background 0.2s, color 0.2s;
        }
        .dock-btn.active {
          background: var(--mint-bg);
          color: var(--mint-text);
          font-weight: 900;
        }
        .dock-ico { font-size: 18px; line-height: 1.1; }
        .dock-badge {
          position: absolute;
          top: 4px;
          right: 14%;
          background: #10B981;
          color: #FFFFFF;
          font-size: 9px;
          font-weight: 900;
          padding: 1px 6px;
          border-radius: 999px;
        }
        .modal-backdrop {
          position: fixed;
          top: 0;
          right: 0;
          bottom: 0;
          left: 0;
          z-index: 9990;
          background: rgba(28, 22, 18, 0.6);
        }
        .sheet {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 9999;
          margin: 0 auto;
          background: #FDFBF7;
          width: 100%;
          max-width: 580px;
          min-height: 240px;
          max-height: 88%;
          border-radius: 30px 30px 0 0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .sheet-grab { width: 44px; height: 5px; border-radius: 999px; background: #DFD6CD; margin: 10px auto 4px; }
        .sheet-hdr {
          padding: 8px 18px 12px;
          border-bottom: 1px solid rgba(130, 110, 95, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .sheet-body {
          padding: 16px 18px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .sheet-img {
          width: 100%;
          border-radius: 20px;
          border: 1.5px solid #EAE2DA;
          box-shadow: var(--shadow-card);
        }
        .sheet-foot {
          padding: 12px 16px 18px;
          background: #FFFFFF;
          border-top: 1px solid rgba(130, 110, 95, 0.1);
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .pdf-btn {
          border: none;
          border-radius: 18px;
          padding: 13px;
          font-size: 13px;
          font-weight: 900;
          cursor: pointer;
        }
        .pdf-card-btn { background: #10B981; color: #FFFFFF; box-shadow: 0 6px 16px rgba(16, 185, 129, 0.25); }
        .pdf-audit-btn { background: var(--cocoa); color: #FFFFFF; }
        .switch-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px;
          background: #FAF7F2;
          border-radius: 20px;
        }
        .toggle-pill {
          border: none;
          padding: 7px 14px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
        }
        .toggle-pill.on { background: var(--mint-bg); color: var(--mint-text); }
        .toggle-pill.off { background: var(--rose-bg); color: var(--rose-text); }
      `}</style>

      {!adminKey ? (
        <section className="login-screen">
          <div className="login-card">
            <div className="mascot-wrap">
              <svg width="46" height="46" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="34" r="22" fill="#FFFFFF" stroke="#10B981" strokeWidth="3" />
                <path d="M32 12C27 12 23 16 23 21C27 21 31 18 32 12Z" fill="#34D399" />
                <path d="M32 12C37 12 41 16 41 21C37 21 33 18 32 12Z" fill="#FBBF24" />
                <circle cx="25" cy="33" r="2.6" fill="#3D342F" />
                <circle cx="39" cy="33" r="2.6" fill="#3D342F" />
                <ellipse cx="21" cy="37" rx="3" ry="1.8" fill="#FDA4AF" />
                <ellipse cx="43" cy="37" rx="3" ry="1.8" fill="#FDA4AF" />
                <path d="M27 39C29 42 35 42 37 39" stroke="#3D342F" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            <h1 className="login-title">Farmer Card Studio ✨</h1>
            <p className="login-sub">Sign in with your Mobile Number &amp; Password</p>

            {loginError && <div className="err-pill">⚠️ {loginError}</div>}

            <form onSubmit={handleLoginSubmit}>
              <div style={{ marginBottom: 13 }}>
                <label className="field-lbl">📱 Mobile Number</label>
                <input
                  className="input-box"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter registered mobile number"
                  autoComplete="username"
                  required
                />
              </div>
              <div style={{ marginBottom: 18 }}>
                <label className="field-lbl">🔐 Password</label>
                <div className="pwd-wrap">
                  <input
                    className="input-box"
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="pwd-toggle"
                    onClick={() => setShowPwd((v) => !v)}
                  >
                    {showPwd ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <button type="submit" className="btn-cute-primary" disabled={loginBusy}>
                {loginBusy ? 'Checking & Waking Server... ✨' : 'Unlock My Dashboard 🌿'}
              </button>
            </form>
            <p style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#9C8F87', margin: '14px 0 0' }}>
              Fast Sync Dashboard • Zero heavy load on Azure Primary
            </p>
          </div>
        </section>
      ) : (
        <div className="studio-shell">
          <header className="app-header">
            <div className="hdr-top">
              <div className="greet-row">
                <div className="avatar-cute">🌾</div>
                <div>
                  <h1 className="hdr-title">Hey Garry ✨</h1>
                  <div className="sync-line">
                    <span
                      className={`dot-pulse ${
                        syncState === 'syncing' ? 'syncing' : syncState === 'err' ? 'err' : ''
                      }`}
                    />
                    <span>{syncLabel}</span>
                  </div>
                </div>
              </div>
              <div className="hdr-actions">
                <button className="pill-btn mint" type="button" onClick={refreshAll}>
                  <span className={syncing ? 'spin' : ''}>↻</span>
                  <span>Refresh</span>
                </button>
                <button className="pill-btn" type="button" title="Logout" onClick={handleLogout}>
                  🔒
                </button>
              </div>
            </div>

            {(activeTab === 'overview' || activeTab === 'cards') && (
              <div className="date-strip">
                <button
                  className={`chip ${selectedDate === getTodayIST() ? 'active' : ''}`}
                  type="button"
                  onClick={() => setSelectedDate(getTodayIST())}
                >
                  Today
                </button>
                <button
                  className={`chip ${selectedDate === getYesterdayIST() ? 'active' : ''}`}
                  type="button"
                  onClick={() => setSelectedDate(getYesterdayIST())}
                >
                  Yesterday
                </button>
                <input
                  className="chip-date-input"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                />
                <button
                  className="chip-all-pdf"
                  type="button"
                  onClick={() =>
                    triggerPdfDownload(
                      `${RENDER2_BULK_PDF_BACKEND}/api/admin/export_daily_pdf?date=${encodeURIComponent(
                        selectedDate
                      )}&key=${encodeURIComponent(adminKey)}`
                    )
                  }
                >
                  ⬇️ All PDF
                </button>
              </div>
            )}
          </header>

          <main className="main-wrap">
            {bannerErr && <div className="err-pill">⚠️ {bannerErr}</div>}

            {activeTab === 'overview' && (
              <section>
                <div className="hero-card">
                  <div className="hero-top">
                    <div>
                      <span className="hero-tag">
                        🌿 Today’s Live Sales • <span>{report?.date || selectedDate}</span>
                      </span>
                      <div className="hero-amount tabular">
                        ₹{Math.round(stats?.total_amount_inr || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="hero-sub tabular">
                        {stats?.total_paid || 0} Paid Orders • {cardOnly} Cards • {stats?.book_count || 0} Books
                      </div>
                    </div>
                    <button
                      className="hero-go-btn"
                      type="button"
                      onClick={() => switchTab('cards')}
                    >
                      Cards →
                    </button>
                  </div>

                  <div className="prog-wrap">
                    <div className="prog-labels">
                      <span>Card Quality Health</span>
                      <span className="tabular">
                        {okPct}% Valid • {npPct + flPct}% Issues
                      </span>
                    </div>
                    <div className="prog-track">
                      <div className="prog-ok" style={{ width: `${okPct}%` }} />
                      <div className="prog-np" style={{ width: `${npPct}%` }} />
                      <div className="prog-fl" style={{ width: `${flPct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="pace-card">
                  <div className="sec-head" style={{ marginBottom: 4 }}>
                    <h2 className="sec-title">
                      ⏱️ {paceCompare.isToday ? `Same-Time Compare (Till ${paceCompare.cutoffLabel})` : 'Day-over-Day Compare'}
                    </h2>
                    {paceCompare.hasPrev && (
                      <span
                        className="badge tabular"
                        style={{
                          background: paceCompare.diffCount >= 0 ? 'var(--mint-bg)' : 'var(--rose-bg)',
                          color: paceCompare.diffCount >= 0 ? 'var(--mint-text)' : 'var(--rose-text)',
                          fontSize: 10.5,
                          padding: '3px 9px',
                        }}
                      >
                        {paceCompare.diffCount >= 0 ? '▲ +' : '▼ '}
                        {paceCompare.diffCount} Cards ({paceCompare.diffAmt >= 0 ? '+' : ''}₹
                        {Math.abs(paceCompare.diffAmt).toLocaleString('en-IN')})
                      </span>
                    )}
                  </div>
                  <div className="pace-grid">
                    <div className="pace-box today">
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--mint-text)' }}>
                        {paceCompare.isToday ? `Today (till ${paceCompare.cutoffLabel})` : selectedDate}
                      </div>
                      <div className="tabular" style={{ fontSize: 18, fontWeight: 900, color: '#064E3B', marginTop: 2 }}>
                        {paceCompare.curCount} Cards • ₹{paceCompare.curAmt.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="pace-box">
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--cocoa-muted)' }}>
                        {paceCompare.isToday
                          ? `Yesterday (till ${paceCompare.cutoffLabel})`
                          : `${getPrevDateStr(selectedDate)} (Full)`}
                      </div>
                      <div className="tabular" style={{ fontSize: 18, fontWeight: 900, color: 'var(--cocoa)', marginTop: 2 }}>
                        {paceCompare.hasPrev
                          ? `${paceCompare.prevCount} Cards • ₹${paceCompare.prevAmt.toLocaleString('en-IN')}`
                          : 'Loading...'}
                      </div>
                      {paceCompare.isToday && paceCompare.hasPrev && (
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--cocoa-muted)', marginTop: 1 }}>
                          Yesterday Full Day: {paceCompare.prevFullCount} Cards (₹
                          {paceCompare.prevFullAmt.toLocaleString('en-IN')})
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bento-grid" style={{ marginTop: 13 }}>
                  <button
                    className="bento-tile bento-mint"
                    type="button"
                    onClick={() => jumpToFilter('OK')}
                  >
                    <div className="bento-icon">✅</div>
                    <div className="bento-label">Valid OK Cards</div>
                    <div className="bento-val tabular">{stats?.ok_count || 0}</div>
                    <div className="bento-foot" style={{ color: 'var(--mint-text)' }}>
                      Photo &amp; Land Verified
                    </div>
                  </button>

                  <button
                    className="bento-tile bento-butter"
                    type="button"
                    onClick={() => jumpToFilter('ISSUES')}
                  >
                    <div className="bento-icon">📸</div>
                    <div className="bento-label">No Photo / Faulty</div>
                    <div className="bento-val tabular">{issTotal}</div>
                    <div className="bento-foot" style={{ color: 'var(--butter-text)' }}>
                      Tap to Inspect Card
                    </div>
                  </button>

                  <button
                    className="bento-tile bento-rose"
                    type="button"
                    onClick={() => switchTab('servers')}
                  >
                    <div className="bento-icon">🩺</div>
                    <div className="bento-label">Backend Errors</div>
                    <div className="bento-val tabular">{stats?.backend_error_count || 0}</div>
                    <div className="bento-foot" style={{ color: 'var(--mint-text)' }}>
                      {(stats?.backend_error_count || 0) > 0 ? 'Needs Code Check' : 'System Healthy'}
                    </div>
                  </button>

                  <button
                    className="bento-tile bento-sky"
                    type="button"
                    onClick={() => jumpToFilter('BOOK')}
                  >
                    <div className="bento-icon">📖</div>
                    <div className="bento-label">Website Books</div>
                    <div className="bento-val tabular">{stats?.book_count || 0}</div>
                    <div className="bento-foot" style={{ color: 'var(--sky-text)' }}>
                      Handbook Orders
                    </div>
                  </button>
                </div>

                <button
                  className="cozy-card"
                  type="button"
                  onClick={() => jumpToFilter('ATTEMPTS')}
                  style={{
                    width: '100%',
                    marginTop: 13,
                    textAlign: 'left',
                    background: 'linear-gradient(135deg, #FFF1F2 0%, #FFFBEB 100%)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--rose-text)' }}>
                      🛑 Stopped / Unpaid Attempts
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--cocoa)', marginTop: 2 }}>
                      {stats?.blocked_count || 0} Blocked • {stats?.warning_count || 0} Warned •{' '}
                      {stats?.abandoned_count || 0} Unpaid Drops
                    </div>
                  </div>
                  <span className="pill-btn" style={{ fontSize: 11 }}>
                    View →
                  </span>
                </button>

                <div className="cozy-card" style={{ marginTop: 13 }}>
                  <div className="sec-head">
                    <h2 className="sec-title">📊 Hourly Activity (6 AM – 11 PM IST)</h2>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--cocoa-muted)' }}>
                      🟢 Today • ⚪ Yest
                    </span>
                  </div>
                  <div className="hour-detail-strip">
                    {activeHourInfo ? (
                      <>
                        <span style={{ color: 'var(--cocoa)' }}>
                          🕐 {formatHourShort(activeHourInfo.hour)} – {formatHourShort(activeHourInfo.hour + 1)}
                          {hoveredHour === null && selectedHour === null ? ' (Peak)' : ''}
                        </span>
                        <span className="tabular" style={{ color: '#047857', fontWeight: 900 }}>
                          Today: {activeHourInfo.count} (₹{activeHourInfo.amount.toLocaleString('en-IN')})
                          {prevReport ? ` • Yest: ${activeHourInfo.yCount} (₹${activeHourInfo.yAmount.toLocaleString('en-IN')})` : ''}
                        </span>
                      </>
                    ) : (
                      <>
                        <span style={{ color: 'var(--cocoa-muted)' }}>Hover or tap any hour bar below</span>
                        <span style={{ color: 'var(--cocoa-muted)' }}>0 Cards • ₹0</span>
                      </>
                    )}
                  </div>
                  <div
                    className="bars-wrap"
                    onMouseLeave={() => setHoveredHour(null)}
                  >
                    {hourlyBars.map((b) => {
                      const isSel = activeHourInfo?.hour === b.hour;
                      return (
                        <button
                          key={b.hour}
                          type="button"
                          className={`bar-col ${isSel ? 'selected' : ''}`}
                          onMouseEnter={() => setHoveredHour(b.hour)}
                          onClick={() => setSelectedHour(b.hour)}
                        >
                          <div className="bar-tooltip tabular">
                            {formatHourShort(b.hour)}: {b.count} (₹{b.amount})
                            {prevReport ? ` | Yest: ${b.yCount}` : ''}
                          </div>
                          {b.count > 0 && <span className="bar-cnt tabular">{b.count}</span>}
                          <div className="bar-pair">
                            {b.yPct > 0 && (
                              <div className="bar-fill-yest" style={{ height: `${b.yPct}%` }} />
                            )}
                            <div
                              className={`bar-fill ${b.count > 0 ? 'has' : ''}`}
                              style={{ height: `${b.pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="bar-axis">
                    <span>6 AM</span>
                    <span>12 PM</span>
                    <span>6 PM</span>
                    <span>11 PM</span>
                  </div>
                </div>

                <div className="cozy-card" style={{ marginTop: 13 }}>
                  <div className="sec-head">
                    <h2 className="sec-title">☁️ Cloud Servers Status</h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        className="sec-link"
                        type="button"
                        onClick={handleToggleAutoPing}
                        style={{
                          background: autoKeepAlive ? '#DCFCE7' : '#F1F5F9',
                          color: autoKeepAlive ? '#166534' : '#475569',
                          borderRadius: 999,
                          padding: '3px 9px',
                          fontSize: 10.5,
                        }}
                      >
                        {autoKeepAlive ? '🟢 Auto 1m: ON' : '⏸️ Auto 1m: OFF'}
                      </button>
                      <button className="sec-link" type="button" onClick={pingAllServers}>
                        Ping All ↻
                      </button>
                    </div>
                  </div>
                  <div className="srv-mini-grid">
                    {serverStates.map((s) => {
                      const cls =
                        s.status === 'online'
                          ? 'ok'
                          : s.status === 'checking' || s.status === 'sleeping'
                          ? ''
                          : 'bad';
                      const msTxt =
                        s.latency !== null
                          ? `${s.latency}ms`
                          : s.status === 'sleeping'
                          ? 'Idle'
                          : s.status;
                      const dot =
                        s.status === 'online'
                          ? '🟢'
                          : s.status === 'checking'
                          ? '🟡'
                          : s.status === 'sleeping'
                          ? '💤'
                          : '🔴';
                      return (
                        <button
                          key={s.id}
                          className={`srv-mini ${cls}`}
                          type="button"
                          onClick={() => switchTab('servers')}
                        >
                          <div className="srv-mini-top">
                            <span>{dot}</span>
                            <span className="tabular">{msTxt}</span>
                          </div>
                          <div className="srv-mini-name">{s.name.split(' (')[0]}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--cocoa-muted)', marginTop: 8 }}>
                    {autoKeepAlive
                      ? `🟢 Auto Keep-Alive ON: Pinging all 3 servers every 1 minute${lastAutoPingTime ? ` • Last ping ${lastAutoPingTime}` : ''}.`
                      : '⚡ Manual Mode: Reports run on Azure Primary (<200ms). Toggle Auto 1m ON to keep all 3 servers awake.'}
                  </div>
                </div>

                <div style={{ marginTop: 13 }}>
                  <div className="sec-head">
                    <h2 className="sec-title">🧾 Recent Cards ({cards.length})</h2>
                    <button className="sec-link" type="button" onClick={() => switchTab('cards')}>
                      See All →
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {cards.length === 0 ? (
                      <div
                        className="cozy-card"
                        style={{
                          textAlign: 'center',
                          fontSize: 12.5,
                          fontWeight: 800,
                          color: 'var(--cocoa-muted)',
                        }}
                      >
                        No paid cards found for {selectedDate} yet 🌱
                      </div>
                    ) : (
                      cards.slice(0, 6).map(renderCardRow)
                    )}
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'cards' && (
              <section>
                <input
                  className="search-box"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="🔍 Search Farmer Name, ID, Aadhaar, Phone..."
                />
                <div className="date-strip" style={{ marginTop: 10 }}>
                  <button
                    className={`chip ${cardFilter === 'ALL' ? 'active' : ''}`}
                    type="button"
                    onClick={() => setCardFilter('ALL')}
                  >
                    All ({cards.length})
                  </button>
                  <button
                    className={`chip ${cardFilter === 'ISSUES' ? 'active' : ''}`}
                    type="button"
                    onClick={() => setCardFilter('ISSUES')}
                  >
                    Issues ({issTotal})
                  </button>
                  <button
                    className={`chip ${cardFilter === 'OK' ? 'active' : ''}`}
                    type="button"
                    onClick={() => setCardFilter('OK')}
                  >
                    OK ({stats?.ok_count || 0})
                  </button>
                  <button
                    className={`chip ${cardFilter === 'BOOK' ? 'active' : ''}`}
                    type="button"
                    onClick={() => setCardFilter('BOOK')}
                  >
                    Books ({stats?.book_count || 0})
                  </button>
                  <button
                    className={`chip ${cardFilter === 'ATTEMPTS' ? 'active' : ''}`}
                    type="button"
                    onClick={() => setCardFilter('ATTEMPTS')}
                  >
                    Stopped ({attempts.length})
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 12 }}>
                  {cardFilter === 'ATTEMPTS' ? (
                    filteredAttempts.length === 0 ? (
                      <div
                        className="cozy-card"
                        style={{
                          textAlign: 'center',
                          fontSize: 12.5,
                          fontWeight: 800,
                          color: 'var(--cocoa-muted)',
                        }}
                      >
                        No blocked or unpaid dropped attempts recorded for {selectedDate} ✨
                      </div>
                    ) : (
                      filteredAttempts.map((a, i) => {
                        const isBlk = a.type === 'BLOCKED';
                        const isWrn = a.type === 'WARNING';
                        const bCls = isBlk ? 'b-fl' : isWrn ? 'b-np' : 'b-bk';
                        const avCls = isBlk ? 'av-fl' : isWrn ? 'av-np' : 'av-bk';
                        const ico = isBlk ? '🛑' : isWrn ? '⚠️' : '💸';
                        const tShort = String(a.time_ist || '').slice(11, 16) || '--:--';
                        return (
                          <div
                            key={`${a.farmer_id || i}-${tShort}`}
                            className="card-item"
                            style={{ cursor: 'default' }}
                          >
                            <div className={`c-avatar ${avCls}`}>{ico}</div>
                            <div className="c-mid">
                              <div className="c-row1">
                                <span className="c-name">{a.farmer_name || 'Unknown'}</span>
                                <span className={`badge ${bCls}`}>{a.type}</span>
                              </div>
                              <div className="c-meta">
                                ID: {a.farmer_id || '-'} {a.state_code ? `• ${a.state_code}` : ''} •{' '}
                                {tShort}
                              </div>
                              {a.reasons && (
                                <div
                                  className="c-issue"
                                  style={{
                                    whiteSpace: 'normal',
                                    color: isBlk ? 'var(--rose-text)' : 'var(--butter-text)',
                                  }}
                                >
                                  {a.reasons}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )
                  ) : filteredCards.length === 0 ? (
                    <div
                      className="cozy-card"
                      style={{
                        textAlign: 'center',
                        fontSize: 12.5,
                        fontWeight: 800,
                        color: 'var(--cocoa-muted)',
                      }}
                    >
                      No matching cards for {selectedDate} 🌸
                    </div>
                  ) : (
                    filteredCards.map(renderCardRow)
                  )}
                </div>
              </section>
            )}

            {activeTab === 'servers' && (
              <section>
                <div
                  className="hero-card"
                  style={{
                    background: 'linear-gradient(135deg, #E8F2FF 0%, #F3EFFF 100%)',
                    marginBottom: 13,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                    ☁️ Server Health &amp; Wake Control
                  </h2>
                  <p style={{ margin: '5px 0 12px', fontSize: 12, fontWeight: 700, color: '#475569' }}>
                    Auto Keep-Alive pings <b>Azure</b>, <b>Render 1</b> &amp; <b>Render 2</b> every
                    60 seconds so all servers stay online &amp; warm.
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      background: autoKeepAlive ? '#ECFDF5' : '#FFFFFF',
                      border: autoKeepAlive ? '1.5px solid #6EE7B7' : '1.5px solid #CBD5E1',
                      borderRadius: 16,
                      padding: '10px 13px',
                      marginBottom: 11,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 900,
                          color: autoKeepAlive ? '#065F46' : '#334155',
                        }}
                      >
                        {autoKeepAlive ? '🟢 Auto-Ping (Every 1 Min): ON' : '⏸️ Auto-Ping (Every 1 Min): OFF'}
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginTop: 2 }}>
                        {autoKeepAlive
                          ? lastAutoPingTime
                            ? `Last auto-ping: ${lastAutoPingTime} • Next in 60s`
                            : 'Pinging all 3 servers every 60s...'
                          : 'Tap ON to automatically keep all 3 servers online'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleAutoPing}
                      className={autoKeepAlive ? 'pill-btn mint' : 'pill-btn'}
                      style={{
                        minWidth: 72,
                        fontWeight: 900,
                        background: autoKeepAlive ? '#059669' : '#E2E8F0',
                        color: autoKeepAlive ? '#FFFFFF' : '#334155',
                      }}
                    >
                      {autoKeepAlive ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <button
                    className="btn-cute-primary"
                    type="button"
                    disabled={wakingAll}
                    onClick={handleWakeAll}
                  >
                    {wakingAll
                      ? '⚡ Waking & Checking All Servers...'
                      : '⚡ Wake & Refresh All 3 Backends Now'}
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                  {serverStates.map((s) => {
                    const dot =
                      s.status === 'online'
                        ? '🟢 Online'
                        : s.status === 'checking'
                        ? '🟡 Checking...'
                        : s.status === 'sleeping'
                        ? '💤 Sleep Mode (Saving Render Hours)'
                        : '🔴 Sleeping / Down';
                    const inf = s.info || {};
                    return (
                      <div key={s.id} className="srv-card">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 10,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 14.5, fontWeight: 900 }}>{s.name}</div>
                            <div
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: 'var(--cocoa-muted)',
                              }}
                            >
                              {s.role}
                            </div>
                            <div style={{ fontSize: 11, fontWeight: 900, marginTop: 4 }}>{dot}</div>
                          </div>
                          <button
                            className="pill-btn mint"
                            type="button"
                            onClick={() => pingSingleNode(s)}
                          >
                            ↻ Wake / Ping
                          </button>
                        </div>
                        <div className="srv-stats">
                          <div>
                            <div style={{ color: 'var(--cocoa-muted)', fontWeight: 700 }}>
                              Latency
                            </div>
                            <div className="tabular" style={{ fontWeight: 900 }}>
                              {s.latency !== null ? `${s.latency} ms` : '--'}
                            </div>
                          </div>
                          <div>
                            <div style={{ color: 'var(--cocoa-muted)', fontWeight: 700 }}>
                              Cashfree
                            </div>
                            <div
                              style={{
                                fontWeight: 900,
                                color: inf.cashfree_enabled ? '#047857' : '#B45309',
                              }}
                            >
                              {inf.cashfree_enabled === undefined
                                ? '...'
                                : inf.cashfree_enabled
                                ? 'Active'
                                : 'Off'}
                            </div>
                          </div>
                          <div>
                            <div style={{ color: 'var(--cocoa-muted)', fontWeight: 700 }}>
                              Fonts/PNG
                            </div>
                            <div
                              style={{
                                fontWeight: 900,
                                color:
                                  inf.harfbuzz_enabled && inf.front_template_present
                                    ? '#047857'
                                    : '#B45309',
                              }}
                            >
                              {inf.harfbuzz_enabled === undefined
                                ? '...'
                                : inf.harfbuzz_enabled && inf.front_template_present
                                ? 'Ready'
                                : 'Check'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {activeTab === 'alerts' && (
              <section>
                <div className="cozy-card" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="avatar-cute"
                      style={{ background: 'linear-gradient(135deg, #FBCFE8, #FDE68A)' }}
                    >
                      🔔
                    </div>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 900 }}>
                        Live Browser &amp; App Alerts
                      </h2>
                      <p
                        style={{
                          margin: '2px 0 0',
                          fontSize: 12,
                          fontWeight: 700,
                          color: 'var(--cocoa-muted)',
                        }}
                      >
                        Instant pop-ups in your browser whenever this Studio dashboard is open or
                        added to Home Screen!
                      </p>
                    </div>
                  </div>

                  <div className="switch-row">
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 900 }}>
                        ⚡ Instant Live Alerts (&lt; 2 sec)
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--cocoa-muted)' }}>
                        Auto-syncs cards &amp; fires instant pop-ups on every new payment
                      </div>
                    </div>
                    <button
                      className={`toggle-pill ${webNotifsEnabled ? 'on' : 'off'}`}
                      type="button"
                      onClick={handleToggleNotifs}
                    >
                      {webNotifsEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <button className="btn-cute-primary" type="button" onClick={handleSendTestAlert}>
                    🔔 Send Test Notification Now
                  </button>

                  <div
                    style={{
                      background: '#E6FAF0',
                      borderRadius: 18,
                      padding: 12,
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: '#065F46',
                      lineHeight: 1.45,
                    }}
                  >
                    📲 <b>Add to Phone Home Screen:</b> Tap Chrome/Safari menu ➔ <b>Add to Home
                    Screen</b> to open Farmer Card Studio directly like a native app!
                  </div>
                </div>
              </section>
            )}
          </main>

          <nav className="bottom-dock">
            <button
              className={`dock-btn ${activeTab === 'overview' ? 'active' : ''}`}
              type="button"
              onClick={() => switchTab('overview')}
            >
              <span className="dock-ico">🏡</span>
              <span>Home</span>
            </button>
            <button
              className={`dock-btn ${activeTab === 'cards' ? 'active' : ''}`}
              type="button"
              onClick={() => switchTab('cards')}
            >
              <span className="dock-ico">🪪</span>
              <span>Cards</span>
              {cards.length > 0 && <span className="dock-badge">{cards.length}</span>}
            </button>
            <button
              className={`dock-btn ${activeTab === 'servers' ? 'active' : ''}`}
              type="button"
              onClick={() => switchTab('servers')}
            >
              <span className="dock-ico">☁️</span>
              <span>Servers</span>
            </button>
            <button
              className={`dock-btn ${activeTab === 'alerts' ? 'active' : ''}`}
              type="button"
              onClick={() => switchTab('alerts')}
            >
              <span className="dock-ico">🔔</span>
              <span>Alerts</span>
            </button>
          </nav>

          {inspectOpen && (
            <div
              className="modal-backdrop"
              onClick={(e) => {
                if (e.target === e.currentTarget) setInspectOpen(false);
              }}
            >
              <div className="sheet">
                <div className="sheet-grab" />
                <div className="sheet-hdr">
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900 }}>
                      {inspectData?.card.farmer_name ||
                        inspectLocalCard?.farmer_name ||
                        'Loading Card...'}
                    </h3>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--cocoa-muted)' }}>
                      {inspectData
                        ? `${inspectData.card.farmer_id} • ${inspectData.card.order_id}`
                        : inspectLocalCard
                        ? `${inspectLocalCard.farmer_id || '-'} • ${inspectLocalCard.order_id || '-'}`
                        : 'Fetching preview...'}
                    </div>
                  </div>
                  <button
                    className="pill-btn"
                    type="button"
                    onClick={() => setInspectOpen(false)}
                  >
                    ✕
                  </button>
                </div>

                <div className="sheet-body">
                  {inspectLoading ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '32px 12px',
                        fontSize: 13,
                        fontWeight: 800,
                        color: 'var(--cocoa-muted)',
                      }}
                    >
                      Loading card details &amp; preview... ✨
                    </div>
                  ) : inspectLocalCard && !inspectLocalCard.session_id ? (
                    <>
                      <div
                        style={{
                          background: 'var(--sky-bg)',
                          color: 'var(--sky-text)',
                          padding: '12px 14px',
                          borderRadius: 18,
                          fontSize: 12,
                          fontWeight: 800,
                        }}
                      >
                        <div style={{ fontWeight: 900, marginBottom: 2 }}>
                          📖 Website / Cashfree Order
                        </div>
                        <div>
                          Transaction confirmed ({inspectLocalCard.health_status}). No extension
                          card template needed.
                        </div>
                      </div>
                      <div className="cozy-card" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                        <div>
                          <b>Order ID:</b> {inspectLocalCard.order_id}
                        </div>
                        <div>
                          <b>Amount:</b> ₹{inspectLocalCard.amount_inr} (
                          {inspectLocalCard.payment_group})
                        </div>
                        <div>
                          <b>Tx ID:</b> {inspectLocalCard.tx_id}
                        </div>
                        <div>
                          <b>Time (IST):</b> {inspectLocalCard.time_ist}
                        </div>
                      </div>
                    </>
                  ) : inspectError ? (
                    <>
                      <div className="err-pill">⚠️ Could not load image preview: {inspectError}</div>
                      {inspectLocalCard && (
                        <div className="cozy-card" style={{ fontSize: 12, lineHeight: 1.55 }}>
                          <div>
                            <b>Order ID:</b> {inspectLocalCard.order_id}
                          </div>
                          <div>
                            <b>Amount:</b> ₹{inspectLocalCard.amount_inr} (
                            {inspectLocalCard.payment_group})
                          </div>
                          <div>
                            <b>Tx ID:</b> {inspectLocalCard.tx_id}
                          </div>
                          <div>
                            <b>Address:</b> {inspectLocalCard.address}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    inspectData && (
                      <>
                        <div
                          style={{
                            background:
                              inspectData.card.health_status === 'OK'
                                ? 'var(--mint-bg)'
                                : inspectData.card.health_status === 'NO_PHOTO'
                                ? 'var(--butter-bg)'
                                : 'var(--rose-bg)',
                            color:
                              inspectData.card.health_status === 'OK'
                                ? 'var(--mint-text)'
                                : inspectData.card.health_status === 'NO_PHOTO'
                                ? 'var(--butter-text)'
                                : 'var(--rose-text)',
                            padding: '12px 14px',
                            borderRadius: 18,
                            fontSize: 12,
                            fontWeight: 800,
                          }}
                        >
                          <div style={{ fontWeight: 900, marginBottom: 2 }}>
                            Status: {inspectData.card.health_status} ({inspectData.card.issue_origin})
                          </div>
                          <div>
                            {inspectData.card.issues && inspectData.card.issues.length > 0
                              ? inspectData.card.issues.map((iss, idx) => (
                                  <div key={idx}>• {iss}</div>
                                ))
                              : 'All fields, address, land & farmer photo look great!'}
                          </div>
                        </div>

                        <div
                          style={{
                            background:
                              inspectData.delivery_mode === 'EXACT_FARMER_DOWNLOAD'
                                ? '#EAF7EE'
                                : '#FFF7E6',
                            border:
                              inspectData.delivery_mode === 'EXACT_FARMER_DOWNLOAD'
                                ? '1px solid #9BD6B0'
                                : '1px solid #F2D28B',
                            color:
                              inspectData.delivery_mode === 'EXACT_FARMER_DOWNLOAD'
                                ? '#166534'
                                : '#92400E',
                            padding: '10px 14px',
                            borderRadius: 14,
                            fontSize: 12,
                            lineHeight: 1.45,
                            fontWeight: 700,
                          }}
                        >
                          {inspectData.delivery_mode === 'EXACT_FARMER_DOWNLOAD' ? (
                            <>
                              <div style={{ fontWeight: 900, marginBottom: 2 }}>
                                ✅ Exact PDF Delivered to Farmer (Snapshot Locked)
                              </div>
                              <div>
                                Downloaded: {inspectData.delivered_at_ist || '-'} IST &nbsp;|&nbsp;
                                Node: {inspectData.delivered_node || '-'} &nbsp;|&nbsp;
                                Downloads: #{inspectData.download_count || 1}
                              </div>
                              {inspectData.pdf_filename && (
                                <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                                  File: {inspectData.pdf_filename} — exact pages rendered below
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div style={{ fontWeight: 900, marginBottom: 2 }}>
                                👁️ Live Preview (No Downloaded Snapshot Saved Yet)
                              </div>
                              <div style={{ fontSize: 11, opacity: 0.9 }}>
                                This order hasn&apos;t downloaded after snapshot logging was enabled. Once downloaded by farmer, the exact PDF pages lock here automatically.
                              </div>
                            </>
                          )}
                        </div>

                        {inspectData.front_image && (
                          <div
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderRadius: 14,
                              padding: 10,
                              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                            }}
                          >
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 900,
                                color: 'var(--cocoa-muted)',
                                marginBottom: 6,
                                display: 'flex',
                                justifyContent: 'space-between',
                              }}
                            >
                              <span>PAGE 1 OF 2 • FRONT CARD (FARMER PDF FORMAT)</span>
                            </div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className="sheet-img" src={inspectData.front_image} alt="Card Front PDF Page 1" />
                          </div>
                        )}

                        {inspectData.back_image && (
                          <div
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderRadius: 14,
                              padding: 10,
                              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                            }}
                          >
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 900,
                                color: 'var(--cocoa-muted)',
                                marginBottom: 6,
                                display: 'flex',
                                justifyContent: 'space-between',
                              }}
                            >
                              <span>PAGE 2 OF 2 • BACK CARD (FARMER PDF FORMAT)</span>
                            </div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className="sheet-img" src={inspectData.back_image} alt="Card Back PDF Page 2" />
                          </div>
                        )}

                        <div className="cozy-card" style={{ fontSize: 12, lineHeight: 1.55 }}>
                          <div>
                            <b>Aadhaar:</b> {inspectData.card.aadhaar} &nbsp;|&nbsp; <b>DOB:</b>{' '}
                            {inspectData.card.dob}
                          </div>
                          <div>
                            <b>Phone:</b> {inspectData.card.phone} &nbsp;|&nbsp; <b>Land Rows:</b>{' '}
                            {inspectData.card.land_count || 0}
                          </div>
                          <div>
                            <b>Amount:</b> ₹{inspectData.card.amount_inr} (
                            {inspectData.card.payment_group}) &nbsp;|&nbsp; <b>Tx:</b>{' '}
                            {inspectData.card.tx_id}
                          </div>
                          <div>
                            <b>Address:</b> {inspectData.card.address}
                          </div>
                        </div>
                      </>
                    )
                  )}
                </div>

                {inspectData && !inspectLoading && !inspectError && (
                  <div className="sheet-foot">
                    <button
                      className="pdf-btn pdf-card-btn"
                      type="button"
                      onClick={() =>
                        window.open(
                          `${inspectData.server}/api/admin/card_pdf_direct?session_id=${encodeURIComponent(
                            inspectData.card.session_id
                          )}&key=${encodeURIComponent(adminKey)}&inline=1`,
                          '_blank',
                          'noopener,noreferrer'
                        )
                      }
                    >
                      👁️ View PDF
                    </button>
                    <button
                      className="pdf-btn pdf-card-btn"
                      type="button"
                      onClick={() =>
                        triggerPdfDownload(
                          `${inspectData.server}/api/admin/card_pdf_direct?session_id=${encodeURIComponent(
                            inspectData.card.session_id
                          )}&key=${encodeURIComponent(adminKey)}`
                        )
                      }
                    >
                      ⬇️ Farmer PDF
                    </button>
                    <button
                      className="pdf-btn pdf-audit-btn"
                      type="button"
                      onClick={() =>
                        triggerPdfDownload(
                          `${inspectData.server}/api/admin/card_audit_pdf?session_id=${encodeURIComponent(
                            inspectData.card.session_id
                          )}&key=${encodeURIComponent(adminKey)}`
                        )
                      }
                    >
                      📄 Audit PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
