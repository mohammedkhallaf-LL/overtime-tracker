# Overtime Tracker

A work-hours analysis dashboard built with React, TypeScript, and Tailwind CSS. Upload your HR attendance `.xlsx` export and instantly see overtime, deficits, core-hours compliance, and compensation calculations.

## Features

- **Excel Upload** — Parses HR attendance exports (supports both Hours and Decimal formats)
- **Overtime & Compensation** — Hour-for-hour comp time tracking with net balance
- **Core Hours Monitoring** — Alerts for 12 PM – 4 PM core window violations (missed, late start, early leave, gaps)
- **Daily Breakdown** — Full table with worked/required/balance/overtime per day
- **Weekly Trends** — Line chart comparing actual vs required hours
- **Smart Alerts** — Critical/warning/info alerts for deficits, unaccounted absences, late patterns, and more
- **Holidays & Leaves** — Add custom holidays and leaves (full day or partial hours) to adjust calculations
- **Weekend/Holiday Work** — All hours on Fri/Sat or holidays count as pure comp time

## Configuration

- **Working days:** Sunday – Thursday
- **Weekends:** Friday & Saturday  
- **Required hours:** 8h/day
- **Shift:** 12:00 PM – 8:00 PM
- **Core hours:** 12:00 PM – 4:00 PM
- **Overtime compensation:** Hour-for-hour comp time

## Getting Started

```bash
npm install
npm run dev
```

## Tech Stack

- React 18 + TypeScript
- Tailwind CSS
- Recharts
- SheetJS (xlsx)
- Lucide Icons
- Vite
