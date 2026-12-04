/**
 * Bikram Sambat (BS) <-> Gregorian (AD) converter (2075 BS - 2090 BS / 2018 - 2034 AD)
 * Reference anchor: 2075-01-01 BS = 2018-04-14 AD
 */

const BS_MONTH_DAYS: Record<number, number[]> = {
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 30, 30, 30, 29, 29, 30, 31],
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2087: [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
};

export const BS_MONTH_NAMES = [
  "Baisakh",
  "Jestha",
  "Ashadh",
  "Shrawan",
  "Bhadra",
  "Ashwin",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
];

const ANCHOR_AD_UTC = Date.UTC(2018, 3, 14); // 2018-04-14 = 2075-01-01 BS
const MS_PER_DAY = 86_400_000;

export interface BSDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-32
  monthName: string;
}

export function adToBs(isoDate: string): BSDate | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / MS_PER_DAY);
  if (diffDays < 0) return null;

  for (let bsYear = 2075; bsYear <= 2090; bsYear++) {
    const months = BS_MONTH_DAYS[bsYear];
    for (let bsMonth = 0; bsMonth < 12; bsMonth++) {
      const dim = months[bsMonth];
      if (diffDays < dim) {
        return {
          year: bsYear,
          month: bsMonth + 1,
          day: diffDays + 1,
          monthName: BS_MONTH_NAMES[bsMonth],
        };
      }
      diffDays -= dim;
    }
  }
  return null;
}

export const BS_MIN_YEAR = 2075;
export const BS_MAX_YEAR = 2090;

export function getBsMonthDays(year: number, month: number): number {
  return BS_MONTH_DAYS[year]?.[month - 1] ?? 30;
}

export function bsToAd(year: number, month: number, day: number): string | null {
  if (year < BS_MIN_YEAR || year > BS_MAX_YEAR || month < 1 || month > 12) return null;
  const maxDay = getBsMonthDays(year, month);
  if (day < 1 || day > maxDay) return null;

  let totalDays = 0;
  for (let yr = BS_MIN_YEAR; yr < year; yr++) {
    totalDays += BS_MONTH_DAYS[yr].reduce((a, b) => a + b, 0);
  }
  for (let mo = 0; mo < month - 1; mo++) {
    totalDays += BS_MONTH_DAYS[year][mo];
  }
  totalDays += day - 1;

  const dt = new Date(ANCHOR_AD_UTC + totalDays * MS_PER_DAY);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

export function getBsMonthFirstWeekday(year: number, month: number): number {
  const firstAd = bsToAd(year, month, 1);
  if (!firstAd) return 0;
  const [y, m, d] = firstAd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun .. 6 = Sat
}

export function formatBSDate(isoDate: string, short = false): string {
  const bs = adToBs(isoDate);
  if (!bs) return isoDate;
  if (short) {
    return `${bs.monthName.slice(0, 3)} ${bs.day}, ${bs.year}`;
  }
  return `${bs.year}-${String(bs.month).padStart(2, "0")}-${String(bs.day).padStart(2, "0")} BS`;
}

/**
 * Nepali Fiscal Year runs from Shrawan 1 (month 4) to Ashadh end (month 3 next year).
 * E.g., Mangsir 2083 -> "FY 2083/84", Baisakh 2083 -> "FY 2082/83"
 */
export function getNepaliFiscalYear(isoDate: string): string {
  const bs = adToBs(isoDate);
  if (!bs) return "FY";
  const startYear = bs.month >= 4 ? bs.year : bs.year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `FY ${startYear}/${endShort}`;
}

/**
 * Returns AD ISO range [startIso, endIso] for a given Nepali Fiscal Year like "FY 2083/84".
 */
export function getNepaliFiscalYearRange(fyLabel: string): { start: string; end: string } | null {
  const m = /^FY\s+(\d{4})\/\d{2}$/.exec(fyLabel);
  if (!m) return null;
  const startBsYear = Number(m[1]);
  if (!BS_MONTH_DAYS[startBsYear] || !BS_MONTH_DAYS[startBsYear + 1]) return null;

  const bsToAdIso = (targetYear: number, targetMonth: number, targetDay: number): string => {
    let totalDays = 0;
    for (let yr = 2075; yr < targetYear; yr++) {
      totalDays += BS_MONTH_DAYS[yr].reduce((a, b) => a + b, 0);
    }
    for (let mo = 0; mo < targetMonth - 1; mo++) {
      totalDays += BS_MONTH_DAYS[targetYear][mo];
    }
    totalDays += targetDay - 1;
    const dt = new Date(ANCHOR_AD_UTC + totalDays * MS_PER_DAY);
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${mo}-${d}`;
  };

  const endAshadhDays = BS_MONTH_DAYS[startBsYear + 1][2];
  return {
    start: bsToAdIso(startBsYear, 4, 1),
    end: bsToAdIso(startBsYear + 1, 3, endAshadhDays),
  };
}
