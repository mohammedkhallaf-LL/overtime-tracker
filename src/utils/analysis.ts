import * as XLSX from 'xlsx';
import type {
  RawDayData, AnalyzedDay, Holiday, Leave, SessionData,
  CoreHoursViolation, Alert, Stats, WeeklyData
} from '../types';

// Friday=5, Saturday=6
const WEEKEND_DAYS = [5, 6];
const REQUIRED_HOURS = 8;
const CORE_START = 12 * 60; // 12:00 PM in minutes
const CORE_END = 16 * 60;   // 04:00 PM in minutes
const CORE_DURATION = 240;   // 4 hours in minutes
const SHIFT_START = 12 * 60; // 12:00 PM

export function parseTimeToHours(val: unknown): number {
  if (!val || val === '-' || val === '' || val === ' ') return 0;
  if (typeof val === 'number') return val;
  const s = String(val).trim();
  if (s.includes(':')) {
    const [h, m] = s.split(':').map(Number);
    return h + (m || 0) / 60;
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

export function parseDateStr(d: unknown): Date | null {
  if (!d) return null;
  if (d instanceof Date) return d;
  const s = String(d).trim();
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  };
  const m = s.match(/(\d{1,2})-(\w{3})-(\d{4})/);
  if (m) return new Date(+m[3], months[m[2]], +m[1]);
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt;
}

export function dayName(d: number): string {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d];
}

export function fmtDate(d: Date | string): string {
  const dt = d instanceof Date ? d : new Date(d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtHours(h: number): string {
  if (h === 0) return '0h';
  const sign = h < 0 ? '-' : '';
  const abs = Math.abs(h);
  const hrs = Math.floor(abs);
  const mins = Math.round((abs - hrs) * 60);
  return mins > 0 ? `${sign}${hrs}h ${mins}m` : `${sign}${hrs}h`;
}

export function fmtTime(d: Date | string | null): string {
  if (!d) return '—';
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function toMinutes(d: Date | string | null): number | null {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return null;
  return dt.getHours() * 60 + dt.getMinutes();
}

function checkCoreHours(sessions: SessionData[], firstCheckIn: Date | null): CoreHoursViolation | null {
  if (!sessions.length && !firstCheckIn) return null;

  // Build minute-by-minute coverage within core window
  let coveredMinutes = 0;
  const covered = new Array(CORE_DURATION).fill(false);

  for (const s of sessions) {
    const inMin = toMinutes(s.checkIn);
    const outMin = toMinutes(s.checkOut);
    if (inMin === null || outMin === null) continue;

    const start = Math.max(inMin, CORE_START);
    const end = Math.min(outMin, CORE_END);

    if (start < end) {
      for (let m = start - CORE_START; m < end - CORE_START; m++) {
        if (!covered[m]) {
          covered[m] = true;
          coveredMinutes++;
        }
      }
    }
  }

  if (coveredMinutes === 0) {
    return { type: 'missed', detail: 'Entirely missed core hours (12–4 PM)', coveredMinutes: 0, requiredMinutes: CORE_DURATION };
  }
  if (coveredMinutes < CORE_DURATION) {
    // Determine if late start or early leave or gap
    const firstCovered = covered.indexOf(true);
    const lastCovered = covered.lastIndexOf(true);
    const gapMinutes = CORE_DURATION - coveredMinutes;

    if (firstCovered > 15) {
      return { type: 'late_start', detail: `Joined core hours ${firstCovered}m late (arrived ~${fmtTime(new Date(2000, 0, 1, 0, CORE_START + firstCovered))})`, coveredMinutes, requiredMinutes: CORE_DURATION };
    }
    if (lastCovered < CORE_DURATION - 16) {
      return { type: 'early_leave', detail: `Left core hours ${CORE_DURATION - 1 - lastCovered}m early`, coveredMinutes, requiredMinutes: CORE_DURATION };
    }
    return { type: 'partial', detail: `Only covered ${coveredMinutes} of ${CORE_DURATION} core minutes (${gapMinutes}m gap)`, coveredMinutes, requiredMinutes: CORE_DURATION };
  }

  return null;
}

export function parseExcel(data: ArrayBuffer): RawDayData[] {
  const wb = XLSX.read(data, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames.find((n) => n.includes('Decimal')) || wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' }) as Record<string, unknown>[];

  const dayMap: Record<string, RawDayData> = {};

  for (const row of rows) {
    const dt = parseDateStr(row['Date']);
    if (!dt) continue;
    const key = dt.toISOString().slice(0, 10);
    if (!dayMap[key]) {
      dayMap[key] = {
        date: dt,
        dateKey: key,
        totalHours: parseTimeToHours(row['Total Hours']),
        payableHours: parseTimeToHours(row['Payable Hours']),
        overtime: parseTimeToHours(row['Overtime']),
        deviation: parseTimeToHours(row['Deviation Time']),
        status: String(row['Status'] || '').trim(),
        shift: String(row['Shift(s)'] || ''),
        firstCheckIn: row['First Check-In'] instanceof Date ? row['First Check-In'] : null,
        lastCheckOut: row['Last Check-Out'] instanceof Date ? row['Last Check-Out'] : null,
        sessions: [],
      };
    }
    const ci = row['Check-in'];
    const co = row['Check-out'];
    if (ci && co && ci instanceof Date && co instanceof Date) {
      dayMap[key].sessions.push({
        checkIn: ci, checkOut: co,
        locIn: String(row['Check-in Location'] || ''),
        locOut: String(row['Check-out Location'] || ''),
        srcIn: String(row['Check-in Source'] || ''),
        srcOut: String(row['Check-out Source'] || ''),
      });
    }
  }

  return Object.values(dayMap).sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function analyzeDays(
  rawDays: RawDayData[],
  holidayKeys: Set<string>,
  leaveMap: Record<string, Leave>
): AnalyzedDay[] {
  return rawDays.map((d) => {
    const dow = d.date.getDay();
    const isWeekend = WEEKEND_DAYS.includes(dow);
    const isHoliday = holidayKeys.has(d.dateKey);
    const leave = leaveMap[d.dateKey];
    const isLeave = !!leave;
    const leaveHours = isLeave ? leave.hours : 0;

    let required = 0;
    let effectiveStatus = d.status;

    if (isWeekend) {
      required = 0;
      effectiveStatus = d.status || 'Weekend';
    } else if (isHoliday) {
      required = 0;
      effectiveStatus = 'Holiday';
    } else if (isLeave && leave.type === 'day') {
      required = 0;
      effectiveStatus = 'Leave';
    } else if (isLeave && leave.type === 'hours') {
      required = REQUIRED_HOURS - leaveHours;
      effectiveStatus = d.status || `Leave (${leaveHours}h)`;
    } else {
      required = REQUIRED_HOURS;
    }

    const totalHours = d.totalHours;
    const balance = totalHours - required;
    const overtimeCalc = (isWeekend || isHoliday) ? totalHours : Math.max(0, balance);
    const deficit = (!isWeekend && !isHoliday && !(isLeave && leave?.type === 'day')) ? Math.max(0, required - totalHours) : 0;

    // Late arrival detection (shift starts at 12:00)
    let lateMinutes = 0;
    if (d.firstCheckIn && !isWeekend && !isHoliday && totalHours > 0) {
      const ci = d.firstCheckIn;
      const checkInMin = ci.getHours() * 60 + ci.getMinutes();
      if (checkInMin > SHIFT_START + 5) lateMinutes = checkInMin - SHIFT_START;
    }

    // Core hours violation
    let coreHoursViolation: CoreHoursViolation | null = null;
    if (!isWeekend && !isHoliday && !(isLeave && leave?.type === 'day') && totalHours > 0) {
      coreHoursViolation = checkCoreHours(d.sessions, d.firstCheckIn);
    }

    return {
      ...d, isWeekend, isHoliday, isLeave, leaveHours, required, balance,
      overtimeCalc, deficit, lateMinutes, effectiveStatus, coreHoursViolation,
    };
  });
}

export function computeStats(analysis: AnalyzedDay[]): Stats {
  const workDays = analysis.filter((d) => !d.isWeekend && !d.isHoliday && !d.isLeave);
  const presentDays = workDays.filter((d) => d.totalHours > 0);
  const weekendWork = analysis.filter((d) => (d.isWeekend || d.isHoliday) && d.totalHours > 0);

  const totalOvertime = analysis.reduce((s, d) => s + d.overtimeCalc, 0);
  const totalDeficit = workDays.reduce((s, d) => s + d.deficit, 0);
  const netBalance = totalOvertime - totalDeficit;
  const totalWorked = analysis.reduce((s, d) => s + d.totalHours, 0);
  const totalRequired = workDays.reduce((s, d) => s + d.required, 0);

  const mostWorked = [...analysis].filter((d) => d.totalHours > 0).sort((a, b) => b.totalHours - a.totalHours).slice(0, 5);
  const leastWorked = [...presentDays].sort((a, b) => a.totalHours - b.totalHours).slice(0, 5);
  const lateArrivals = analysis.filter((d) => d.lateMinutes > 0).sort((a, b) => b.lateMinutes - a.lateMinutes);
  const coreViolations = analysis.filter((d) => d.coreHoursViolation !== null);

  // Weekly aggregation
  const weekMap: Record<string, WeeklyData> = {};
  for (const d of analysis) {
    const ws = new Date(d.date);
    const dayOffset = ws.getDay(); // Sun=0
    ws.setDate(ws.getDate() - dayOffset);
    const wk = ws.toISOString().slice(0, 10);
    if (!weekMap[wk]) weekMap[wk] = { week: wk, worked: 0, required: 0, overtime: 0, deficit: 0 };
    weekMap[wk].worked += d.totalHours;
    weekMap[wk].required += d.required;
    weekMap[wk].overtime += d.overtimeCalc;
    weekMap[wk].deficit += d.deficit;
  }
  const weeklyData = Object.values(weekMap).sort((a, b) => a.week.localeCompare(b.week));

  // Generate alerts
  const alerts: Alert[] = [];

  // Critical: net deficit
  if (netBalance < -4) {
    alerts.push({ id: 'net-deficit', severity: 'critical', title: 'Significant Time Deficit', message: `You owe ${fmtHours(Math.abs(netBalance))} (≈${(Math.abs(netBalance) / 8).toFixed(1)} days). Consider working extra to compensate.` });
  }

  // Critical: core hours violations
  const missedCore = coreViolations.filter((d) => d.coreHoursViolation?.type === 'missed');
  if (missedCore.length > 0) {
    alerts.push({ id: 'core-missed', severity: 'critical', title: `Core Hours Missed (${missedCore.length} day${missedCore.length > 1 ? 's' : ''})`, message: `You completely missed the 12–4 PM core window on: ${missedCore.map((d) => fmtDate(d.date)).join(', ')}` });
  }

  // Warning: partial core hours
  const partialCore = coreViolations.filter((d) => d.coreHoursViolation?.type !== 'missed');
  if (partialCore.length > 0) {
    alerts.push({ id: 'core-partial', severity: 'warning', title: `Core Hours Partially Covered (${partialCore.length} day${partialCore.length > 1 ? 's' : ''})`, message: partialCore.map((d) => `${fmtDate(d.date)}: ${d.coreHoursViolation?.detail}`).join(' · ') });
  }

  // Warning: consistently late
  if (lateArrivals.length >= 3) {
    alerts.push({ id: 'late-pattern', severity: 'warning', title: `Late Arrival Pattern (${lateArrivals.length} days)`, message: `You checked in after 12:05 PM on ${lateArrivals.length} days. Average delay: ${Math.round(lateArrivals.reduce((s, d) => s + d.lateMinutes, 0) / lateArrivals.length)}m.` });
  }

  // Warning: deficit days
  const deficitDays = workDays.filter((d) => d.deficit > 0);
  if (deficitDays.length > 0) {
    alerts.push({ id: 'deficit-days', severity: 'warning', title: `Short Days (${deficitDays.length})`, message: `Days with fewer than 8h: ${deficitDays.map((d) => `${fmtDate(d.date)} (${fmtHours(d.totalHours)})`).join(', ')}` });
  }

  // Info: weekend work
  if (weekendWork.length > 0) {
    const totalWeekendHrs = weekendWork.reduce((s, d) => s + d.totalHours, 0);
    alerts.push({ id: 'weekend-work', severity: 'info', title: `Weekend/Holiday Work (${weekendWork.length} days)`, message: `You worked ${fmtHours(totalWeekendHrs)} on weekends/holidays — all counts as comp time.` });
  }

  // Info: positive balance
  if (netBalance > 0) {
    alerts.push({ id: 'net-surplus', severity: 'info', title: 'Comp Time Available', message: `You have ${fmtHours(netBalance)} (≈${(netBalance / 8).toFixed(1)} days) of comp time banked.` });
  }

  // Absent working days with no leave
  const absentDays = workDays.filter((d) => d.totalHours === 0 && !d.isLeave && !d.status.toLowerCase().includes('weekend'));
  if (absentDays.length > 0) {
    alerts.push({ id: 'absent-noLeave', severity: 'critical', title: `Unaccounted Absences (${absentDays.length})`, message: `No check-in and no leave recorded on: ${absentDays.map((d) => fmtDate(d.date)).join(', ')}. Add a leave or check with HR.` });
  }

  return {
    totalDays: analysis.length, workDays: workDays.length, presentDays: presentDays.length,
    weekendWorkDays: weekendWork.length, totalOvertime, totalDeficit, netBalance,
    totalWorked, totalRequired, mostWorked, leastWorked, lateArrivals, coreViolations,
    weeklyData, weekendWork,
    avgDaily: presentDays.length ? totalWorked / presentDays.length : 0,
    alerts: alerts.sort((a, b) => {
      const sev = { critical: 0, warning: 1, info: 2 };
      return sev[a.severity] - sev[b.severity];
    }),
  };
}
