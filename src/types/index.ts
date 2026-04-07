export interface RawDayData {
  date: Date;
  dateKey: string;
  totalHours: number;
  payableHours: number;
  overtime: number;
  deviation: number;
  status: string;
  shift: string;
  firstCheckIn: Date | null;
  lastCheckOut: Date | null;
  sessions: SessionData[];
}

export interface SessionData {
  checkIn: Date | string;
  checkOut: Date | string;
  locIn: string;
  locOut: string;
  srcIn: string;
  srcOut: string;
}

export interface AnalyzedDay extends RawDayData {
  isWeekend: boolean;
  isHoliday: boolean;
  isLeave: boolean;
  leaveHours: number;
  required: number;
  balance: number;
  overtimeCalc: number;
  deficit: number;
  lateMinutes: number;
  effectiveStatus: string;
  coreHoursViolation: CoreHoursViolation | null;
}

export interface CoreHoursViolation {
  type: 'missed' | 'partial' | 'late_start' | 'early_leave';
  detail: string;
  coveredMinutes: number;
  requiredMinutes: number; // 240 = 4 hours
}

export interface Holiday {
  name: string;
  date: string;
}

export interface Leave {
  type: 'day' | 'hours';
  date: string;
  hours: number;
  reason: string;
}

export interface Alert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  date?: Date;
}

export interface WeeklyData {
  week: string;
  worked: number;
  required: number;
  overtime: number;
  deficit: number;
}

export interface Stats {
  totalDays: number;
  workDays: number;
  presentDays: number;
  weekendWorkDays: number;
  totalOvertime: number;
  totalDeficit: number;
  netBalance: number;
  totalWorked: number;
  totalRequired: number;
  mostWorked: AnalyzedDay[];
  leastWorked: AnalyzedDay[];
  lateArrivals: AnalyzedDay[];
  coreViolations: AnalyzedDay[];
  weeklyData: WeeklyData[];
  weekendWork: AnalyzedDay[];
  avgDaily: number;
  alerts: Alert[];
}

export type Tab = 'dashboard' | 'daily' | 'alerts' | 'settings';
