import { useState, useMemo, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Cell, LineChart, Line, CartesianGrid, Legend, ReferenceLine
} from 'recharts';
import {
  Upload, Calendar, Clock, AlertTriangle, AlertCircle, Info,
  ChevronRight, X, TrendingUp, TrendingDown, Zap, Sun, Moon,
  Shield, Plus, Trash2, FileSpreadsheet, LayoutDashboard, List,
  Bell, Settings
} from 'lucide-react';
import type { RawDayData, AnalyzedDay, Holiday, Leave, Tab, Alert, Stats } from './types';
import { parseExcel, analyzeDays, computeStats, fmtDate, fmtHours, fmtTime, dayName } from './utils/analysis';

// ─── Severity styles ──────────────────────────────────────────
const severityConfig = {
  critical: {
    bg: 'bg-red-500/10', border: 'border-red-500/30', text: 'text-red-400',
    icon: AlertCircle, badge: 'bg-red-500/20 text-red-400',
  },
  warning: {
    bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400',
    icon: AlertTriangle, badge: 'bg-amber-500/20 text-amber-400',
  },
  info: {
    bg: 'bg-blue-500/10', border: 'border-blue-500/30', text: 'text-blue-400',
    icon: Info, badge: 'bg-blue-500/20 text-blue-400',
  },
};

// ─── Sub-components ───────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = 'bg-surface-3/60 text-ink-muted';
  if (s.includes('present')) cls = 'bg-emerald-500/15 text-emerald-400';
  else if (s === 'weekend') cls = 'bg-violet-500/15 text-violet-400';
  else if (s.includes('absent')) cls = 'bg-red-500/15 text-red-400';
  else if (s.includes('holiday')) cls = 'bg-amber-500/15 text-amber-400';
  else if (s.includes('leave')) cls = 'bg-cyan-500/15 text-cyan-400';
  return <span className={`badge ${cls}`}>{status || '—'}</span>;
}

function CoreHoursBadge({ violation }: { violation: AnalyzedDay['coreHoursViolation'] }) {
  if (!violation) return <span className="badge bg-emerald-500/15 text-emerald-400">✓ Full</span>;
  const pct = Math.round((violation.coveredMinutes / violation.requiredMinutes) * 100);
  const cls = violation.type === 'missed' ? 'bg-red-500/15 text-red-400' : 'bg-amber-500/15 text-amber-400';
  return <span className={`badge ${cls}`}>{pct}% covered</span>;
}

function Metric({ label, value, sub, color = 'text-ink-primary' }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="text-center">
      <div className={`text-2xl md:text-3xl font-extrabold font-mono leading-none ${color}`}>{value}</div>
      {sub && <div className={`text-[11px] mt-0.5 ${color} opacity-70`}>{sub}</div>}
      <div className="text-[11px] text-ink-muted mt-1.5 uppercase tracking-widest font-semibold">{label}</div>
    </div>
  );
}

function AlertCard({ alert }: { alert: Alert }) {
  const cfg = severityConfig[alert.severity];
  const Icon = cfg.icon;
  return (
    <div className={`alert-bar ${cfg.bg} ${cfg.border}`}>
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${cfg.text}`} />
      <div className="min-w-0">
        <div className={`font-bold text-sm ${cfg.text}`}>{alert.title}</div>
        <div className="text-ink-secondary text-xs mt-0.5 leading-relaxed">{alert.message}</div>
      </div>
    </div>
  );
}

function FileUpload({ onData }: { onData: (buf: ArrayBuffer) => void }) {
  const [drag, setDrag] = useState(false);
  const handleFile = (f: File) => {
    const r = new FileReader();
    r.onload = (e) => onData(e.target!.result as ArrayBuffer);
    r.readAsArrayBuffer(f);
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
      onClick={() => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xls'; inp.onchange = (e: any) => handleFile(e.target.files[0]); inp.click(); }}
      className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300
        ${drag ? 'border-neon-blue bg-neon-blue/5 scale-[1.01]' : 'border-surface-3 hover:border-ink-muted'}`}
    >
      <Upload className="w-10 h-10 text-ink-muted mx-auto mb-3" />
      <div className="text-base font-semibold">Drop your attendance .xlsx here</div>
      <div className="text-sm text-ink-muted mt-1">or click to browse</div>
    </div>
  );
}

function HolidayManager({ holidays, setHolidays }: { holidays: Holiday[]; setHolidays: (h: Holiday[]) => void }) {
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const add = () => { if (!name || !date) return; setHolidays([...holidays, { name, date }]); setName(''); setDate(''); };
  return (
    <div className="glass-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Sun className="w-4 h-4 text-amber-400" />
        <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">Holidays</span>
      </div>
      <div className="flex gap-2 flex-wrap mb-3">
        <input placeholder="Holiday name" value={name} onChange={(e) => setName(e.target.value)} className="input-field flex-1 min-w-[120px]" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field" />
        <button onClick={add} className="btn-primary bg-amber-500 hover:bg-amber-400 flex items-center gap-1"><Plus className="w-4 h-4" />Add</button>
      </div>
      {holidays.length === 0 && <p className="text-ink-muted text-xs">No holidays added</p>}
      <div className="flex flex-wrap gap-1.5">
        {holidays.map((h, i) => (
          <span key={i} className="badge bg-amber-500/15 text-amber-400 pr-1.5">
            {h.name} · {fmtDate(h.date)}
            <button onClick={() => setHolidays(holidays.filter((_, j) => j !== i))} className="ml-1 opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
          </span>
        ))}
      </div>
    </div>
  );
}

function LeaveManager({ leaves, setLeaves }: { leaves: Leave[]; setLeaves: (l: Leave[]) => void }) {
  const [type, setType] = useState<'day' | 'hours'>('day');
  const [date, setDate] = useState('');
  const [hours, setHours] = useState('');
  const [reason, setReason] = useState('');
  const add = () => { if (!date) return; setLeaves([...leaves, { type, date, hours: type === 'hours' ? parseFloat(hours) || 0 : 8, reason }]); setDate(''); setHours(''); setReason(''); };
  return (
    <div className="glass-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Moon className="w-4 h-4 text-cyan-400" />
        <span className="text-[11px] font-bold uppercase tracking-widest text-cyan-400">Leaves</span>
      </div>
      <div className="flex gap-2 flex-wrap mb-3 items-center">
        <select value={type} onChange={(e) => setType(e.target.value as any)} className="input-field">
          <option value="day">Full Day</option>
          <option value="hours">Hours</option>
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-field" />
        {type === 'hours' && <input placeholder="Hours" type="number" value={hours} onChange={(e) => setHours(e.target.value)} className="input-field w-20" />}
        <input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="input-field flex-1 min-w-[100px]" />
        <button onClick={add} className="btn-primary bg-cyan-500 hover:bg-cyan-400 text-surface-0 flex items-center gap-1"><Plus className="w-4 h-4" />Add</button>
      </div>
      {leaves.length === 0 && <p className="text-ink-muted text-xs">No leaves added</p>}
      <div className="flex flex-wrap gap-1.5">
        {leaves.map((l, i) => (
          <span key={i} className="badge bg-cyan-500/15 text-cyan-400 pr-1.5">
            {fmtDate(l.date)} · {l.type === 'day' ? 'Full day' : `${l.hours}h`} {l.reason && `· ${l.reason}`}
            <button onClick={() => setLeaves(leaves.filter((_, j) => j !== i))} className="ml-1 opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
          </span>
        ))}
      </div>
    </div>
  );
}

function DailyTable({ analysis }: { analysis: AnalyzedDay[] }) {
  return (
    <div className="glass-card overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b-2 border-surface-3">
            {['Date', 'Day', 'Status', 'Worked', 'Required', 'Balance', 'Overtime', 'Core Hrs', 'Check-in', 'Check-out'].map((h) => (
              <th key={h} className="px-3 py-3 text-left text-[11px] uppercase tracking-widest text-ink-muted font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {analysis.map((d, i) => (
            <tr key={i}
              className={`border-b border-surface-3/50 transition-colors hover:bg-surface-2/60
                ${d.isWeekend ? 'bg-violet-500/[0.03]' : d.isHoliday ? 'bg-amber-500/[0.03]' : ''}`}
            >
              <td className="px-3 py-2.5 font-medium">{fmtDate(d.date)}</td>
              <td className={`px-3 py-2.5 ${d.isWeekend ? 'text-violet-400' : ''}`}>{dayName(d.date.getDay())}</td>
              <td className="px-3 py-2.5"><StatusBadge status={d.effectiveStatus} /></td>
              <td className="px-3 py-2.5 font-mono font-semibold">{fmtHours(d.totalHours)}</td>
              <td className="px-3 py-2.5 text-ink-muted">{fmtHours(d.required)}</td>
              <td className={`px-3 py-2.5 font-mono font-bold ${d.balance > 0 ? 'text-emerald-400' : d.balance < 0 ? 'text-red-400' : 'text-ink-muted'}`}>
                {d.balance > 0 ? '+' : ''}{fmtHours(d.balance)}
              </td>
              <td className={`px-3 py-2.5 font-mono ${d.overtimeCalc > 0 ? 'text-blue-400 font-bold' : 'text-ink-muted'}`}>
                {d.overtimeCalc > 0 ? fmtHours(d.overtimeCalc) : '—'}
              </td>
              <td className="px-3 py-2.5"><CoreHoursBadge violation={d.coreHoursViolation} /></td>
              <td className="px-3 py-2.5 text-ink-secondary font-mono text-xs">{fmtTime(d.firstCheckIn)}</td>
              <td className="px-3 py-2.5 text-ink-secondary font-mono text-xs">{fmtTime(d.lastCheckOut)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Tooltip ──────────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-card-alt p-3 text-xs shadow-xl">
      <div className="font-semibold mb-1">{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex justify-between gap-4">
          <span className="text-ink-muted">{p.name}</span>
          <span className="font-mono font-semibold" style={{ color: p.color }}>{p.value}h</span>
        </div>
      ))}
    </div>
  );
};

// ─── Main App ─────────────────────────────────────────────────
export default function App() {
  const [rawDays, setRawDays] = useState<RawDayData[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [loaded, setLoaded] = useState(false);

  const handleUpload = useCallback((buf: ArrayBuffer) => {
    setRawDays(parseExcel(buf));
    setLoaded(true);
    setTab('dashboard');
  }, []);

  const holidayKeys = useMemo(() => new Set(holidays.map((h) => new Date(h.date).toISOString().slice(0, 10))), [holidays]);
  const leaveMap = useMemo(() => {
    const m: Record<string, Leave> = {};
    for (const l of leaves) m[new Date(l.date).toISOString().slice(0, 10)] = l;
    return m;
  }, [leaves]);

  const analysis = useMemo(() => analyzeDays(rawDays, holidayKeys, leaveMap), [rawDays, holidayKeys, leaveMap]);
  const stats = useMemo(() => analysis.length ? computeStats(analysis) : null, [analysis]);

  const dailyChartData = useMemo(() => analysis.map((d) => ({
    name: `${d.date.getDate()}/${d.date.getMonth() + 1}`,
    worked: +d.totalHours.toFixed(2),
    required: d.required,
    balance: +d.balance.toFixed(2),
    isWeekend: d.isWeekend,
  })), [analysis]);

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'alerts', label: 'Alerts', icon: Bell },
    { key: 'daily', label: 'Daily Log', icon: List },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const criticalCount = stats?.alerts.filter((a) => a.severity === 'critical').length || 0;

  return (
    <div className="min-h-screen bg-surface-0 font-body text-ink-primary">
      {/* Subtle grid texture */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.03]"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.3) 1px, transparent 0)', backgroundSize: '32px 32px' }} />

      <div className="relative max-w-[1200px] mx-auto px-4 py-6 md:px-6 md:py-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 animate-fade-in">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full bg-neon-blue animate-pulse-soft" />
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-neon-blue">Overtime Tracker</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-black tracking-tight">
              Work Hours<span className="text-neon-blue">.</span>
            </h1>
          </div>

          {loaded && (
            <nav className="flex gap-1 bg-surface-1 border border-surface-3/50 rounded-xl p-1">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = tab === t.key;
                return (
                  <button key={t.key} onClick={() => setTab(t.key)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200
                      ${active ? 'bg-neon-blue text-white shadow-lg shadow-neon-blue/20' : 'text-ink-muted hover:text-ink-primary hover:bg-surface-2'}`}>
                    <Icon className="w-4 h-4" />
                    <span className="hidden sm:inline">{t.label}</span>
                    {t.key === 'alerts' && criticalCount > 0 && (
                      <span className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{criticalCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {/* No data state */}
        {!loaded && (
          <div className="max-w-xl mx-auto mt-16 space-y-6 animate-slide-up">
            <FileUpload onData={handleUpload} />
            <HolidayManager holidays={holidays} setHolidays={setHolidays} />
            <LeaveManager leaves={leaves} setLeaves={setLeaves} />
          </div>
        )}

        {/* Settings tab */}
        {loaded && tab === 'settings' && (
          <div className="space-y-5 animate-slide-up">
            <FileUpload onData={handleUpload} />
            <div className="grid md:grid-cols-2 gap-5">
              <HolidayManager holidays={holidays} setHolidays={setHolidays} />
              <LeaveManager leaves={leaves} setLeaves={setLeaves} />
            </div>
          </div>
        )}

        {/* Alerts tab */}
        {loaded && tab === 'alerts' && stats && (
          <div className="space-y-3 animate-slide-up">
            {stats.alerts.length === 0 && (
              <div className="glass-card p-8 text-center">
                <Shield className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                <div className="text-lg font-semibold">All Clear</div>
                <div className="text-ink-muted text-sm mt-1">No alerts or warnings found</div>
              </div>
            )}
            {stats.alerts.map((a) => <AlertCard key={a.id} alert={a} />)}

            {/* Core Hours Detail */}
            {stats.coreViolations.length > 0 && (
              <div className="glass-card p-5 mt-4">
                <div className="flex items-center gap-2 mb-4">
                  <Clock className="w-4 h-4 text-amber-400" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">Core Hours Detail (12 PM – 4 PM)</span>
                </div>
                <div className="space-y-2">
                  {stats.coreViolations.map((d, i) => (
                    <div key={i} className="flex items-center justify-between py-2 border-b border-surface-3/50 last:border-0">
                      <div>
                        <div className="text-sm font-semibold">{fmtDate(d.date)} <span className="text-ink-muted font-normal">({dayName(d.date.getDay())})</span></div>
                        <div className="text-xs text-ink-muted mt-0.5">{d.coreHoursViolation?.detail}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <CoreHoursBadge violation={d.coreHoursViolation} />
                        <div className="text-xs text-ink-muted font-mono">
                          {fmtTime(d.firstCheckIn)} → {fmtTime(d.lastCheckOut)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dashboard */}
        {loaded && tab === 'dashboard' && stats && (
          <div className="space-y-5 animate-slide-up">
            {/* Top alerts banner */}
            {stats.alerts.filter((a) => a.severity === 'critical').length > 0 && (
              <div className="space-y-2">
                {stats.alerts.filter((a) => a.severity === 'critical').map((a) => <AlertCard key={a.id} alert={a} />)}
              </div>
            )}

            {/* KPI row */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { label: 'Net Balance', value: `${stats.netBalance >= 0 ? '+' : ''}${stats.netBalance.toFixed(1)}`, sub: 'hours', color: stats.netBalance >= 0 ? 'text-emerald-400' : 'text-red-400' },
                { label: 'Overtime', value: stats.totalOvertime.toFixed(1), sub: 'comp hours', color: 'text-blue-400' },
                { label: 'Deficit', value: stats.totalDeficit.toFixed(1), sub: 'hours owed', color: stats.totalDeficit > 0 ? 'text-red-400' : 'text-emerald-400' },
                { label: 'Avg Daily', value: stats.avgDaily.toFixed(1), sub: 'hours/day', color: stats.avgDaily >= 8 ? 'text-emerald-400' : 'text-amber-400' },
                { label: 'Core Violations', value: String(stats.coreViolations.length), sub: 'days', color: stats.coreViolations.length > 0 ? 'text-amber-400' : 'text-emerald-400' },
              ].map((m, i) => (
                <div key={i} className="glass-card p-4" style={{ animationDelay: `${i * 60}ms` }}>
                  <Metric {...m} />
                </div>
              ))}
            </div>

            {/* Compensation Summary */}
            <div className="glass-card p-5">
              <div className="flex items-center gap-2 mb-5">
                <Zap className="w-4 h-4 text-neon-blue" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-neon-blue">Compensation Summary — Hour for Hour</span>
              </div>
              <div className="grid md:grid-cols-3 gap-6">
                <div>
                  <div className="text-xs text-ink-muted mb-1">Overtime earned</div>
                  <div className="flex items-baseline gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <span className="text-2xl font-extrabold font-mono text-emerald-400">+{fmtHours(stats.totalOvertime)}</span>
                  </div>
                  <div className="text-xs text-ink-muted mt-1">Weekday excess + weekend/holiday work</div>
                </div>
                <div>
                  <div className="text-xs text-ink-muted mb-1">Deficit to cover</div>
                  <div className="flex items-baseline gap-2">
                    <TrendingDown className="w-4 h-4 text-red-400" />
                    <span className="text-2xl font-extrabold font-mono text-red-400">−{fmtHours(stats.totalDeficit)}</span>
                  </div>
                  <div className="text-xs text-ink-muted mt-1">Short days under 8h</div>
                </div>
                <div>
                  <div className="text-xs text-ink-muted mb-1">{stats.netBalance >= 0 ? 'Comp time available' : 'Time to make up'}</div>
                  <div className="flex items-baseline gap-2">
                    <Calendar className="w-4 h-4" style={{ color: stats.netBalance >= 0 ? '#34d399' : '#f87171' }} />
                    <span className={`text-2xl font-extrabold font-mono ${stats.netBalance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {stats.netBalance >= 0 ? '+' : ''}{fmtHours(stats.netBalance)}
                    </span>
                  </div>
                  <div className="text-xs text-ink-muted mt-1">
                    ≈ {Math.abs(stats.netBalance / 8).toFixed(1)} comp {stats.netBalance >= 0 ? 'days off' : 'days to work'}
                  </div>
                </div>
              </div>
            </div>

            {/* Charts row */}
            <div className="grid lg:grid-cols-2 gap-5">
              {/* Daily Bar */}
              <div className="glass-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-ink-muted mb-4">Daily Hours vs Required</div>
                <div className="h-[240px]">
                  <ResponsiveContainer>
                    <BarChart data={dailyChartData} barCategoryGap="15%">
                      <CartesianGrid strokeDasharray="3 3" stroke="#2d3148" />
                      <XAxis dataKey="name" tick={{ fill: '#8b90a8', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#8b90a8', fontSize: 11 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <ReferenceLine y={8} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: '8h', fill: '#fbbf24', fontSize: 10 }} />
                      <Bar dataKey="worked" name="Worked" radius={[4, 4, 0, 0]}>
                        {dailyChartData.map((d, i) => (
                          <Cell key={i} fill={d.isWeekend ? '#a78bfa' : d.worked >= d.required && d.required > 0 ? '#34d399' : d.worked > 0 ? '#f87171' : '#2d3148'} fillOpacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex gap-4 justify-center mt-3">
                  {[['Met/Over', '#34d399'], ['Short', '#f87171'], ['Weekend', '#a78bfa']].map(([l, c]) => (
                    <div key={l} className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                      <div className="w-2.5 h-2.5 rounded-sm" style={{ background: c as string }} />{l}
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Trend */}
              <div className="glass-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-ink-muted mb-4">Weekly Trend</div>
                <div className="h-[240px]">
                  <ResponsiveContainer>
                    <LineChart data={stats.weeklyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#2d3148" />
                      <XAxis dataKey="week" tick={{ fill: '#8b90a8', fontSize: 10 }} tickFormatter={(v: string) => { const dt = new Date(v); return `${dt.getDate()}/${dt.getMonth() + 1}`; }} />
                      <YAxis tick={{ fill: '#8b90a8', fontSize: 11 }} />
                      <Tooltip content={<ChartTooltip />} />
                      <Line type="monotone" dataKey="worked" stroke="#3b82f6" strokeWidth={2.5} dot={{ fill: '#3b82f6', r: 4 }} name="Worked" />
                      <Line type="monotone" dataKey="required" stroke="#fbbf24" strokeWidth={2} strokeDasharray="6 3" dot={false} name="Required" />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Insights grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* Most worked */}
              <div className="glass-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-red-400 mb-4 flex items-center gap-2">
                  <TrendingUp className="w-3.5 h-3.5" />Most Worked
                </div>
                {stats.mostWorked.map((d, i) => (
                  <div key={i} className="flex items-center justify-between py-2.5 border-b border-surface-3/40 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{fmtDate(d.date)}</div>
                      <div className="text-[11px] text-ink-muted">{dayName(d.date.getDay())} · <StatusBadge status={d.effectiveStatus} /></div>
                    </div>
                    <span className="font-mono font-extrabold text-lg text-blue-400">{fmtHours(d.totalHours)}</span>
                  </div>
                ))}
              </div>

              {/* Least worked (present) */}
              <div className="glass-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400 mb-4 flex items-center gap-2">
                  <TrendingDown className="w-3.5 h-3.5" />Least Worked (Present)
                </div>
                {stats.leastWorked.length === 0 && <p className="text-ink-muted text-xs">No data</p>}
                {stats.leastWorked.map((d, i) => (
                  <div key={i} className="flex items-center justify-between py-2.5 border-b border-surface-3/40 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{fmtDate(d.date)}</div>
                      <div className="text-[11px] text-ink-muted">{dayName(d.date.getDay())}</div>
                    </div>
                    <span className={`font-mono font-extrabold text-lg ${d.totalHours < 8 ? 'text-red-400' : 'text-ink-primary'}`}>{fmtHours(d.totalHours)}</span>
                  </div>
                ))}
              </div>

              {/* Weekend / Holiday work */}
              <div className="glass-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-violet-400 mb-4 flex items-center gap-2">
                  <Moon className="w-3.5 h-3.5" />Weekend / Holiday Work
                </div>
                {stats.weekendWork.length === 0 && <p className="text-ink-muted text-xs">None recorded</p>}
                {stats.weekendWork.map((d, i) => (
                  <div key={i} className="flex items-center justify-between py-2.5 border-b border-surface-3/40 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{fmtDate(d.date)}</div>
                      <div className="text-[11px] text-ink-muted">{dayName(d.date.getDay())} · {d.isHoliday ? 'Holiday' : 'Weekend'}</div>
                    </div>
                    <span className="font-mono font-extrabold text-lg text-violet-400">+{fmtHours(d.totalHours)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Daily Log tab */}
        {loaded && tab === 'daily' && <div className="animate-slide-up"><DailyTable analysis={analysis} /></div>}

        {/* Footer */}
        <footer className="mt-12 py-6 border-t border-surface-3/30 text-center text-[11px] text-ink-muted">
          Core hours: 12:00 PM – 4:00 PM · Shift: 12 PM – 8 PM · Weekends: Fri & Sat · 8h/day required
        </footer>
      </div>
    </div>
  );
}
