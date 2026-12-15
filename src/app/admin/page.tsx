'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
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
} from 'lucide-react';

const BACKEND_SERVERS = [
  'https://farmer-card-f6fradh5cde3esgq.indiasouthcentral-01.azurewebsites.net',
  'https://agristack-extension.onrender.com',
  'https://agristack-extension-qaau.onrender.com',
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

export default function AdminMobileApp() {
  const [adminKey, setAdminKey] = useState<string>('');
  const [keyInput, setKeyInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isReady, setIsReady] = useState<boolean>(false);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIST());
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [activeServer, setActiveServer] = useState<string>(BACKEND_SERVERS[0]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [filterTab, setFilterTab] = useState<'ALL' | 'ISSUES' | 'OK' | 'BOOK'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [inspectOpen, setInspectOpen] = useState<boolean>(false);
  const [inspectLoading, setInspectLoading] = useState<boolean>(false);
  const [inspectData, setInspectData] = useState<InspectResponse | null>(null);
  const [inspectError, setInspectError] = useState<string>('');

  const [notifyStatus, setNotifyStatus] = useState<string>('');
  const [sendingNotify, setSendingNotify] = useState<boolean>(false);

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

  const fetchWithFailover = useCallback(async (path: string, keyVal: string) => {
    let lastErr: Error | null = null;
    for (const base of BACKEND_SERVERS) {
      try {
        const res = await fetch(`${base}${path}`, {
          headers: { 'X-Admin-Key': keyVal },
        });
        if (res.status === 403) {
          throw new Error('INVALID_KEY');
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        setActiveServer(base);
        return { data: await res.json(), server: base };
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'INVALID_KEY') {
          throw err;
        }
        lastErr = err instanceof Error ? err : new Error('Server unreachable');
      }
    }
    throw lastErr || new Error('All servers unreachable');
  }, []);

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

  useEffect(() => {
    if (isReady && adminKey) {
      loadDailyReport(selectedDate, adminKey);
    }
  }, [isReady, adminKey, selectedDate, loadDailyReport]);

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
      const { data } = await fetchWithFailover(
        `/api/admin/card_inspect?session_id=${encodeURIComponent(card.session_id)}&key=${encodeURIComponent(adminKey)}`,
        adminKey
      );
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
        { method: 'POST', headers: { 'X-Admin-Key': adminKey } }
      );
      const data = await res.json();
      if (res.ok) {
        const ch = data.channels || {};
        setNotifyStatus(
          `Alert dispatched! Push (ntfy): ${ch.ntfy || 'ok'} | SMS (${data.notify_phone}): ${ch.fast2sms || 'not configured'}`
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

  if (!isReady) return null;

  if (!adminKey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">Farmer Card Admin</h1>
              <p className="text-xs text-slate-500">Live Mobile Card Monitor &amp; Audit App</p>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition active:scale-[0.98]"
          >
            Unlock Mobile Dashboard
          </button>
        </form>
      </div>
    );
  }

  const stats = report?.stats;

  return (
    <div className="max-w-3xl mx-auto pb-20">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-emerald-800 text-white px-4 py-3.5 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold tracking-tight flex items-center gap-2">
              <span>🌾 Farmer Card Admin</span>
            </h1>
            <p className="text-[11px] text-emerald-100">
              Live Progress • Tap any card to view Front/Back &amp; PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => loadDailyReport(selectedDate, adminKey)}
              className="p-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 active:scale-95 transition"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-lg bg-emerald-900/60 hover:bg-emerald-900 active:scale-95 transition"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Date Selector + Full Daily PDF Download */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedDate(getTodayIST())}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedDate === getTodayIST()
                ? 'bg-white text-emerald-900'
                : 'bg-emerald-700/80 text-emerald-100'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => setSelectedDate(getYesterdayIST())}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedDate === getYesterdayIST()
                ? 'bg-white text-emerald-900'
                : 'bg-emerald-700/80 text-emerald-100'
            }`}
          >
            Yesterday
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2.5 py-1 rounded-lg bg-emerald-700/90 text-white text-xs font-semibold border border-emerald-600 focus:outline-none"
          />
          <a
            href={`${activeServer}/api/admin/export_daily_pdf?date=${encodeURIComponent(selectedDate)}&key=${encodeURIComponent(adminKey)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>All Cards PDF</span>
          </a>
        </div>
      </header>

      <main className="p-3.5 space-y-3.5">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
            Error: {errorMsg}
          </div>
        )}

        {/* Stats Summary Grid */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500">Total Paid / Revenue</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">
                {stats.total_paid}{' '}
                <span className="text-sm font-bold text-emerald-700">
                  (₹{Math.round(stats.total_amount_inr)})
                </span>
              </div>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-200 shadow-sm">
              <div className="text-[11px] font-semibold text-emerald-800">Valid OK Cards</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5">{stats.ok_count}</div>
            </div>
            <div className="bg-amber-50 rounded-xl p-3 border border-amber-200 shadow-sm">
              <div className="text-[11px] font-semibold text-amber-800">No Photo</div>
              <div className="text-xl font-black text-amber-700 mt-0.5">{stats.no_photo_count}</div>
            </div>
            <div className="bg-red-50 rounded-xl p-3 border border-red-200 shadow-sm">
              <div className="text-[11px] font-semibold text-red-800">Faulty Cards</div>
              <div className="text-xl font-black text-red-700 mt-0.5">{stats.faulty_count}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500">Backend Errors</div>
              <div
                className={`text-xl font-black mt-0.5 ${
                  stats.backend_error_count > 0 ? 'text-red-600' : 'text-emerald-600'
                }`}
              >
                {stats.backend_error_count}
              </div>
            </div>
            <div className="bg-blue-50 rounded-xl p-3 border border-blue-200 shadow-sm">
              <div className="text-[11px] font-semibold text-blue-800">Book Orders</div>
              <div className="text-xl font-black text-blue-700 mt-0.5">{stats.book_count}</div>
            </div>
          </div>
        )}

        {/* Daily Evening Notification Card */}
        {report && (
          <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-extrabold text-slate-800">
                  Daily 8:00 PM Notification ({report.notify_phone})
                </span>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  report.sms_configured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {report.sms_configured ? 'SMS Active' : 'Mobile Push Ready'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={report.ntfy_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Subscribe Mobile Push</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                onClick={triggerTestNotification}
                disabled={sendingNotify}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-300 disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{sendingNotify ? 'Sending...' : 'Send Report Alert Now'}</span>
              </button>
            </div>

            {notifyStatus && (
              <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                {notifyStatus}
              </div>
            )}
          </div>
        )}

        {/* Filter Tabs + Search */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Farmer Name, ID (51762392458), Phone, Aadhaar..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(['ALL', 'ISSUES', 'OK', 'BOOK'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  filterTab === tab
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {tab === 'ALL' && `All (${report?.cards.length || 0})`}
                {tab === 'ISSUES' &&
                  `Faulty / No Photo (${(stats?.faulty_count || 0) + (stats?.no_photo_count || 0)})`}
                {tab === 'OK' && `Valid OK (${stats?.ok_count || 0})`}
                {tab === 'BOOK' && `Book (${stats?.book_count || 0})`}
              </button>
            ))}
          </div>
        </div>

        {/* Card List */}
        {loading && !report && (
          <div className="text-center py-12 text-xs font-semibold text-slate-500">
            Loading cards from production server...
          </div>
        )}

        {!loading && filteredCards.length === 0 && (
          <div className="text-center py-10 bg-white rounded-xl border border-slate-200 text-xs font-semibold text-slate-500">
            No matching cards found for {selectedDate}.
          </div>
        )}

        <div className="space-y-2.5">
          {filteredCards.map((card) => {
            const isFaulty = card.health_status === 'FAULTY';
            const isNoPhoto = card.health_status === 'NO_PHOTO';
            const isBook = card.health_status === 'BOOK';

            return (
              <button
                key={card.session_id || card.order_id}
                onClick={() => (card.session_id ? openInspector(card) : null)}
                className={`w-full text-left bg-white rounded-xl p-3.5 border shadow-sm transition active:scale-[0.99] ${
                  isFaulty
                    ? 'border-red-300 bg-red-50/40'
                    : isNoPhoto
                    ? 'border-amber-300 bg-amber-50/40'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-slate-900 truncate">
                      {card.farmer_name}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      ID: <span className="font-mono">{card.farmer_id}</span> • {card.state_code} • ₹
                      {card.amount_inr}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isFaulty
                        ? 'bg-red-600 text-white'
                        : isNoPhoto
                        ? 'bg-amber-500 text-white'
                        : isBook
                        ? 'bg-blue-600 text-white'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {isFaulty && <XCircle className="w-3 h-3" />}
                    {isNoPhoto && <Camera className="w-3 h-3" />}
                    {isBook && <BookOpen className="w-3 h-3" />}
                    {card.health_status === 'OK' && <CheckCircle2 className="w-3 h-3" />}
                    {card.health_status}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span>🕒 {card.time_ist || '-'}</span>
                  <span>🌾 Land: {card.land_count}</span>
                  <span>{card.has_photo ? '📸 Photo OK' : '⚠️ No Photo'}</span>
                  <span>📱 {card.phone}</span>
                </div>

                {card.issues.length > 0 && (
                  <div className="mt-2 text-[11px] font-bold text-red-700 bg-white/80 rounded-lg px-2.5 py-1 border border-red-200/70">
                    {card.issue_origin === 'BACKEND_ERROR' ? '⚙️ Backend: ' : '👤 Portal/User: '}
                    {card.issues.join(' • ')}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </main>

      {/* Card Inspector Modal (Shows Front + Back + Details + PDF Downloads) */}
      {inspectOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between z-10">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  {inspectData?.card.farmer_name || 'Inspecting Card...'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  ID: {inspectData?.card.farmer_id || '-'} • Order: {inspectData?.card.order_id || '-'}
                </p>
              </div>
              <button
                onClick={() => setInspectOpen(false)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {inspectLoading && (
                <div className="py-12 text-center text-xs font-bold text-slate-500">
                  Rendering live Front &amp; Back card from backend...
                </div>
              )}

              {inspectError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {inspectError}
                </div>
              )}

              {inspectData && (
                <>
                  {/* Issue Diagnosis Banner */}
                  {inspectData.card.issues.length > 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs space-y-1">
                      <div className="font-extrabold text-amber-900 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>
                          Diagnosis ({inspectData.card.issue_origin}):
                        </span>
                      </div>
                      <ul className="list-disc pl-5 text-red-800 font-semibold">
                        {inspectData.card.issues.map((iss, idx) => (
                          <li key={idx}>{iss}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>All fields, land records &amp; photo rendered cleanly!</span>
                    </div>
                  )}

                  {/* PDF Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={`${activeServer}/download_card_file?session_id=${encodeURIComponent(inspectData.card.session_id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Card PDF</span>
                    </a>
                    <a
                      href={`${activeServer}/api/admin/card_audit_pdf?session_id=${encodeURIComponent(inspectData.card.session_id)}&key=${encodeURIComponent(adminKey)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Download Audit Sheet PDF</span>
                    </a>
                  </div>

                  {/* Rendered Front & Back Card Images */}
                  {inspectData.front_image && (
                    <div className="space-y-3">
                      <div>
                        <div className="text-[11px] font-extrabold text-slate-500 uppercase mb-1">
                          Front Preview
                        </div>
                        <img
                          src={inspectData.front_image}
                          alt="Card Front"
                          className="w-full rounded-xl border border-slate-300 shadow-sm"
                        />
                      </div>
                      {inspectData.back_image && (
                        <div>
                          <div className="text-[11px] font-extrabold text-slate-500 uppercase mb-1">
                            Back Preview
                          </div>
                          <img
                            src={inspectData.back_image}
                            alt="Card Back"
                            className="w-full rounded-xl border border-slate-300 shadow-sm"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Server Record Details */}
                  <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-1.5">
                    <div className="font-extrabold text-slate-800 mb-1">Server Record Details</div>
                    <div>
                      <b>Name:</b> {inspectData.card.farmer_name} | <b>Farmer ID:</b>{' '}
                      {inspectData.card.farmer_id}
                    </div>
                    <div>
                      <b>Aadhaar:</b> {inspectData.card.aadhaar} | <b>DOB:</b>{' '}
                      {inspectData.card.dob} | <b>Gender:</b> {inspectData.card.gender}
                    </div>
                    <div>
                      <b>Phone:</b> {inspectData.card.phone} | <b>Land Records:</b>{' '}
                      {inspectData.card.land_count} | <b>Photo:</b>{' '}
                      {inspectData.card.has_photo ? 'Present' : 'Missing'}
                    </div>
                    <div>
                      <b>Address:</b> {inspectData.card.address}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
