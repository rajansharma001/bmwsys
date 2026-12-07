/**
 * Formats numbers using Nepali / Indian grouping (e.g., 648320 -> "Rs. 6,48,320")
 */
export function formatNPR(amount: number, includePrefix = true): string {
  const isNegative = amount < 0;
  const abs = Math.abs(Math.round(amount * 100) / 100);
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: abs % 1 !== 0 ? 2 : 0,
  }).format(abs);

  const prefix = includePrefix ? "Rs. " : "";
  return `${isNegative ? "-" : ""}${prefix}${formatted}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const monthName = months[Number(m) - 1] ?? m;
  return `${monthName} ${Number(d)}, ${y}`;
}

export function formatDDMMYYYY(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function formatDateTime(isoTimestamp: string): string {
  if (!isoTimestamp) return "—";
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  return dt.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatUpdatedTime(isoTimestamp?: string): string {
  if (!isoTimestamp) return "—";
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  return dt.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Converts multi-word bank names into uppercase initials for compact table cells
 * (e.g., "Muktinath Bikas Bank Ltd." -> "MBBL", "eSewa" -> "eSewa").
 */
export function formatBankInitials(name?: string): string {
  const clean = (name || "").trim();
  if (!clean) return "";
  const words = clean.split(/[\s\-_/]+/).filter(Boolean);
  if (words.length <= 1) return clean;
  return words
    .map((w) => {
      const letters = w.replace(/[^A-Za-z0-9]/g, "");
      return letters ? letters[0].toUpperCase() : "";
    })
    .join("");
}

/**
 * Converts full staff names into uppercase initials for compact table cells
 * (e.g., "Rajan Sharma" -> "RS"). Single-word names are kept as-is.
 */
export function formatNameInitials(name?: string): string {
  return formatBankInitials(name);
}

/**
 * Generates a unique 10-digit numeric text ticket number (fits 6-15 digit rule).
 * Example: 2026120210
 */
export function generateSuggestedTicketNumber(
  existingNumbers: string[],
  dateIso?: string
): string {
  const existingSet = new Set(existingNumbers);
  const fallbackDate = new Date().toISOString().slice(0, 10);
  const datePart = (dateIso || fallbackDate).replace(/-/g, ""); // 8 digits: YYYYMMDD
  for (let seq = 1; seq <= 999; seq++) {
    const candidate = `${datePart}${String(seq).padStart(2, "0")}`; // 10-11 digits
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  return String(Date.now()).slice(-10);
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
): void {
  const escapeCell = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null) return "";
    let str = String(val);
    // Neutralize Excel/Sheets CSV formula injection on string cells
    if (typeof val === "string" && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
