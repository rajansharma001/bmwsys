import { adToBs, BS_MONTH_NAMES, bsToAd, getBsMonthDays } from "@/lib/nepaliDate";

export type CalendarMode = "AD" | "BS";
export type DatePreset = "today" | "month" | "lastMonth" | "year" | "all";

const AD_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function getMonthKey(isoDate: string, mode: CalendarMode): string {
  if (!isoDate || isoDate.length < 7) return "";
  if (mode === "BS") {
    const bs = adToBs(isoDate);
    if (bs) return `${bs.year}-${pad2(bs.month)}`;
  }
  return isoDate.slice(0, 7);
}

export function getLastNMonthKeys(
  baseIso: string,
  mode: CalendarMode,
  count = 6
): string[] {
  if (mode === "BS") {
    const bs = adToBs(baseIso);
    if (bs) {
      const out: string[] = [];
      let y = bs.year;
      let m = bs.month;
      for (let i = 0; i < count; i++) {
        out.unshift(`${y}-${pad2(m)}`);
        m -= 1;
        if (m < 1) {
          m = 12;
          y -= 1;
        }
      }
      return out;
    }
  }

  const [y, m] = baseIso.slice(0, 7).split("-").map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`);
  }
  return out;
}

export function formatMonthKeyLabel(
  key: string,
  mode: CalendarMode,
  short = false
): string {
  if (key === "all") return "All Time";
  const [yStr, mStr] = key.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return key;

  if (mode === "BS") {
    const name = BS_MONTH_NAMES[m - 1] ?? mStr;
    return short ? name.slice(0, 3) : `${name} ${y}`;
  }
  const name = AD_SHORT_MONTHS[m - 1] ?? mStr;
  return short ? name : `${name} ${y}`;
}

export function getPresetDateRange(
  preset: DatePreset,
  todayIso: string,
  mode: CalendarMode
): { from: string; to: string } {
  if (preset === "all") return { from: "", to: "" };
  if (preset === "today") return { from: todayIso, to: todayIso };

  if (mode === "BS") {
    const bs = adToBs(todayIso);
    if (bs) {
      if (preset === "month") {
        const from = bsToAd(bs.year, bs.month, 1);
        if (from) return { from, to: todayIso };
      } else if (preset === "lastMonth") {
        const prevYear = bs.month === 1 ? bs.year - 1 : bs.year;
        const prevMonth = bs.month === 1 ? 12 : bs.month - 1;
        const from = bsToAd(prevYear, prevMonth, 1);
        const to = bsToAd(prevYear, prevMonth, getBsMonthDays(prevYear, prevMonth));
        if (from && to) return { from, to };
      } else if (preset === "year") {
        const from = bsToAd(bs.year, 1, 1);
        if (from) return { from, to: todayIso };
      }
    }
  }

  const [y, m] = todayIso.split("-").map(Number);
  if (preset === "month") {
    return { from: `${y}-${pad2(m)}-01`, to: todayIso };
  }
  if (preset === "lastMonth") {
    const start = new Date(Date.UTC(y, m - 2, 1));
    const end = new Date(Date.UTC(y, m - 1, 0));
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }
  return { from: `${y}-01-01`, to: todayIso };
}

export function getLastNDays(baseIso: string, count = 7): string[] {
  const [y, m, d] = baseIso.split("-").map(Number);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i));
    out.push(
      `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
    );
  }
  return out;
}

export function formatDayShortLabel(isoDate: string, mode: CalendarMode): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  if (mode === "BS") {
    const bs = adToBs(isoDate);
    if (bs) return `${bs.monthName.slice(0, 3)} ${bs.day}`;
  }
  const [, mStr, dStr] = isoDate.split("-");
  const m = Number(mStr);
  const d = Number(dStr);
  return `${AD_SHORT_MONTHS[(m || 1) - 1]} ${d || 1}`;
}
