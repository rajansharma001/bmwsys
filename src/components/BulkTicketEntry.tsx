"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Download,
  FileSpreadsheet,
  Info,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { AddTicketInput, useStore } from "@/context/StoreContext";
import {
  createId,
  formatNPR,
  generateSuggestedTicketNumber,
} from "@/lib/format";
import { PaymentMethod, PaymentStatus } from "@/types";
import StaffSelect from "@/components/StaffSelect";

const TICKET_DIGITS_REGEX = /^\d{6,15}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const TEMPLATE_HEADERS = [
  "Date of Booking",
  "Ticket Number",
  "Passenger Name",
  "From",
  "To",
  "Rate",
  "Payment Status",
  "Paid Amount",
  "Payment Method",
  "Bank / eSewa",
  "Who Booked",
  "Who Received",
  "Contact Number",
  "Paying Name",
  "Payment Date",
  "Remarks",
];

interface DraftRow extends AddTicketInput {
  _rowId: string;
}

interface BulkDefaults {
  dateOfBooking: string;
  paymentStatus: PaymentStatus;
  paymentMethod: Exclude<PaymentMethod, "None">;
  bankAccountId: string;
  whoBooked: string;
  whoReceivedPayment: string;
}

function parseFlexibleDate(raw: string, fallback: string): string {
  const s = raw.trim();
  if (!s) return fallback;
  if (ISO_DATE_REGEX.test(s)) return s;

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // YYYY/MM/DD
  const ymd = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(s);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Text date e.g. "03 Dec 2026" or "Dec 3, 2026"
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000 && parsed.getFullYear() <= 2100) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  return fallback;
}

function looksLikeDate(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  return (
    ISO_DATE_REGEX.test(s) ||
    /^\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}$/.test(s) ||
    /^\d{4}[/\-.]\d{1,2}[/\-.]\d{1,2}$/.test(s) ||
    /^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}$/.test(s) ||
    /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(s)
  );
}

function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
}

function parseStatus(raw: string, fallback: PaymentStatus): PaymentStatus {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes("refund")) return "Refund";
  if (s.includes("part")) return "Partially Paid";
  if (s.includes("pend") || s.includes("unpaid") || s.includes("due") || s === "credit") {
    return "Pending";
  }
  if (s.includes("paid") || s === "settled" || s === "done" || s === "ok") return "Paid";
  return fallback;
}

function parseMethod(
  raw: string,
  status: PaymentStatus,
  fallback: Exclude<PaymentMethod, "None">
): PaymentMethod {
  if (status === "Pending") return "None";
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes("esewa") || s.includes("e-sewa") || s.includes("khalti") || s.includes("wallet")) {
    return "eSewa";
  }
  if (s.includes("qr") || s.includes("fonepay")) return "QR Payment";
  if (s.includes("bank") || s.includes("transfer") || s.includes("connectips") || s.includes("cheque")) {
    return "Bank Transfer";
  }
  if (s.includes("cash")) return "Cash";
  return fallback;
}

function splitRow(line: string, delimiter: "\t" | ","): string[] {
  if (delimiter === "\t") {
    return line.split("\t").map((cell) => {
      const trimmed = cell.trim();
      if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
        return trimmed.slice(1, -1).replace(/""/g, '"').trim();
      }
      return trimmed;
    });
  }
  // CSV splitter respecting quoted commas
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

type FieldKey =
  | "dateOfBooking"
  | "ticketNumber"
  | "customerName"
  | "fromLocation"
  | "toLocation"
  | "rate"
  | "paymentStatus"
  | "paidAmount"
  | "paymentMethod"
  | "whoBooked"
  | "whoReceivedPayment"
  | "contactNumber"
  | "payingName"
  | "dateOfPayment"
  | "remarks"
  | "bankAccountName";

function detectHeaderColumn(cell: string): FieldKey | null {
  const h = cell.trim().toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");
  if (!h) return null;
  if (h.includes("payment date") || h.includes("date of payment") || h.includes("paid date") || h.includes("refund date")) {
    return "dateOfPayment";
  }
  if (h === "date" || h.includes("booking date") || h.includes("date of booking") || h.includes("travel date")) {
    return "dateOfBooking";
  }
  if (h.includes("ticket")) return "ticketNumber";
  if (h.includes("paying") || h.includes("payer")) return "payingName";
  if (h.includes("passenger") || h.includes("customer") || h === "name") return "customerName";
  if (h === "from" || h.includes("departure") || h.includes("origin")) return "fromLocation";
  if (h === "to" || h.includes("destination") || h.includes("arrival")) return "toLocation";
  if (h.includes("paid amount") || h.includes("amount paid") || h === "paid" || h.includes("refund amount")) {
    return "paidAmount";
  }
  if (h.includes("rate") || h.includes("fare") || h.includes("price") || h === "amount" || h.includes("total")) {
    return "rate";
  }
  if (h.includes("status")) return "paymentStatus";
  if (h.includes("method") || h.includes("mode")) return "paymentMethod";
  if (h.includes("bank") || h.includes("wallet") || h.includes("account")) return "bankAccountName";
  if (h.includes("booked")) return "whoBooked";
  if (h.includes("received") || h.includes("collector") || h.includes("cashier") || h.includes("handled")) {
    return "whoReceivedPayment";
  }
  if (h.includes("contact") || h.includes("phone") || h.includes("mobile")) return "contactNumber";
  if (h.includes("remark") || h.includes("note") || h.includes("seat")) return "remarks";
  return null;
}

interface BulkTicketEntryProps {
  onImportSuccess?: () => void;
}

export default function BulkTicketEntry({ onImportSuccess }: BulkTicketEntryProps) {
  const {
    state,
    isSaving,
    selectedDate,
    knownLocations,
    knownStaff,
    defaultBankAccount,
    addTicketsBulk,
    pushToast,
  } = useStore();

  const [defaults, setDefaults] = useState<BulkDefaults>(() => ({
    dateOfBooking: selectedDate,
    paymentStatus: "Paid",
    paymentMethod: "Cash",
    bankAccountId: defaultBankAccount?.id || "",
    whoBooked: knownStaff[0] || "",
    whoReceivedPayment: knownStaff[0] || "",
  }));

  const [rawPaste, setRawPaste] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [saveNewLocations, setSaveNewLocations] = useState(true);
  const [showSampleGuide, setShowSampleGuide] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const existingTicketNumbers = useMemo(
    () => new Set(state.tickets.map((t) => t.ticketNumber)),
    [state.tickets]
  );

  const staffLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const name of knownStaff) {
      map.set(name.toLowerCase(), name);
    }
    return map;
  }, [knownStaff]);

  const locationLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of knownLocations) {
      map.set(loc.toLowerCase(), loc);
    }
    return map;
  }, [knownLocations]);

  const bankLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of state.bankAccounts) {
      map.set(acc.name.toLowerCase(), acc.id);
      map.set(acc.accountType.toLowerCase(), acc.id);
    }
    return map;
  }, [state.bankAccounts]);

  const makeBlankRow = (): DraftRow => {
    const isPending = defaults.paymentStatus === "Pending";
    return {
      _rowId: createId("row"),
      dateOfBooking: defaults.dateOfBooking || selectedDate,
      ticketNumber: "",
      customerName: "",
      fromLocation: "",
      toLocation: "",
      rate: 0,
      paidAmount: 0,
      refundAmount: 0,
      whoBooked: defaults.whoBooked || knownStaff[0] || "",
      paymentStatus: defaults.paymentStatus,
      paymentMethod: isPending ? "None" : defaults.paymentMethod,
      bankAccountId:
        isPending || defaults.paymentMethod === "Cash"
          ? ""
          : defaults.bankAccountId || defaultBankAccount?.id || "",
      dateOfPayment: isPending ? "" : defaults.dateOfBooking || selectedDate,
      payingName: "",
      contactNumber: "",
      whoReceivedPayment: isPending
        ? ""
        : defaults.whoReceivedPayment || defaults.whoBooked || knownStaff[0] || "",
      remarks: "",
    };
  };

  const parsePastedText = (text: string, append = false) => {
    setFormError(null);
    const lines = text
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);

    if (lines.length === 0) {
      setFormError("Paste at least one row from Excel or Google Sheets.");
      return;
    }

    const delimiter: "\t" | "," = lines.some((l) => l.includes("\t")) ? "\t" : ",";
    const firstCells = splitRow(lines[0], delimiter);

    // Detect if Row 1 is a header row (2+ recognized column names)
    const headerMapping: Array<FieldKey | null> = firstCells.map(detectHeaderColumn);
    const recognizedCount = headerMapping.filter(Boolean).length;
    const hasHeader = recognizedCount >= 2;
    const dataLines = hasHeader ? lines.slice(1) : lines;

    if (dataLines.length === 0) {
      setFormError("Only a header row was found — paste data rows underneath it too.");
      return;
    }

    const parsedRows: DraftRow[] = [];

    for (const line of dataLines) {
      const cells = splitRow(line, delimiter);
      if (cells.every((c) => !c.trim())) continue;

      const values: Partial<Record<FieldKey, string>> = {};

      if (hasHeader) {
        headerMapping.forEach((key, idx) => {
          if (key && cells[idx] !== undefined) {
            values[key] = cells[idx];
          }
        });
      } else {
        // Headerless smart positional mapping:
        // If column 0 looks like a date -> [Date, TicketNo, Passenger, From, To, Rate, Status, Paid, Method, Booked, Received, Contact, PayingName, PayDate, Remarks]
        // Else -> [TicketNo, Passenger, From, To, Rate, Status, Paid, Method, Booked, Received, Contact, PayingName, PayDate, Remarks]
        const startsWithDate = looksLikeDate(cells[0] || "");
        const positionalOrder: FieldKey[] = startsWithDate
          ? [
              "dateOfBooking",
              "ticketNumber",
              "customerName",
              "fromLocation",
              "toLocation",
              "rate",
              "paymentStatus",
              "paidAmount",
              "paymentMethod",
              "bankAccountName",
              "whoBooked",
              "whoReceivedPayment",
              "contactNumber",
              "payingName",
              "dateOfPayment",
              "remarks",
            ]
          : [
              "ticketNumber",
              "customerName",
              "fromLocation",
              "toLocation",
              "rate",
              "paymentStatus",
              "paidAmount",
              "paymentMethod",
              "bankAccountName",
              "whoBooked",
              "whoReceivedPayment",
              "contactNumber",
              "payingName",
              "dateOfPayment",
              "remarks",
            ];
        positionalOrder.forEach((key, idx) => {
          if (cells[idx] !== undefined) {
            values[key] = cells[idx];
          }
        });
      }

      const dateOfBooking = parseFlexibleDate(
        values.dateOfBooking || "",
        defaults.dateOfBooking || selectedDate
      );
      const rawTicketDigits = (values.ticketNumber || "").replace(/\D/g, "").slice(0, 15);
      const customerName = (values.customerName || "").trim();
      const rawFrom = (values.fromLocation || "").trim();
      const rawTo = (values.toLocation || "").trim();
      const fromLocation = locationLookup.get(rawFrom.toLowerCase()) || rawFrom;
      const toLocation = locationLookup.get(rawTo.toLowerCase()) || rawTo;
      const rate = parseAmount(values.rate || "");
      const paymentStatus = parseStatus(values.paymentStatus || "", defaults.paymentStatus);
      const paymentMethod = parseMethod(
        values.paymentMethod || "",
        paymentStatus,
        defaults.paymentMethod
      );

      const parsedPaidOrRefund = parseAmount(values.paidAmount || "");
      const paidAmount =
        paymentStatus === "Paid"
          ? rate
          : paymentStatus === "Pending" || paymentStatus === "Refund"
          ? 0
          : parsedPaidOrRefund > 0
          ? Math.min(rate, parsedPaidOrRefund)
          : Math.round(rate / 2);

      const refundAmount =
        paymentStatus === "Refund"
          ? parsedPaidOrRefund > 0
            ? Math.min(rate, parsedPaidOrRefund)
            : rate
          : 0;

      const rawBooked = (values.whoBooked || "").trim();
      const matchedBooked =
        rawBooked && rawBooked.toLowerCase() !== "admin"
          ? staffLookup.get(rawBooked.toLowerCase()) || rawBooked
          : defaults.whoBooked || knownStaff[0] || "";

      const rawReceived = (values.whoReceivedPayment || "").trim();
      const matchedReceived =
        paymentStatus === "Pending"
          ? ""
          : rawReceived && rawReceived.toLowerCase() !== "admin"
          ? staffLookup.get(rawReceived.toLowerCase()) || rawReceived
          : defaults.whoReceivedPayment || matchedBooked;

      const rawBank = (values.bankAccountName || "").trim().toLowerCase();
      let resolvedBankId = defaults.bankAccountId || defaultBankAccount?.id || "";
      if (rawBank && bankLookup.has(rawBank)) {
        resolvedBankId = bankLookup.get(rawBank)!;
      } else if (paymentMethod === "eSewa") {
        const esewaAcc = state.bankAccounts.find((b) => b.accountType === "eSewa");
        if (esewaAcc) resolvedBankId = esewaAcc.id;
      }

      const dateOfPayment =
        paymentStatus === "Pending"
          ? ""
          : parseFlexibleDate(values.dateOfPayment || "", dateOfBooking);

      parsedRows.push({
        _rowId: createId("row"),
        dateOfBooking,
        ticketNumber: rawTicketDigits,
        customerName,
        fromLocation,
        toLocation,
        rate,
        paidAmount,
        refundAmount,
        whoBooked: matchedBooked,
        paymentStatus,
        paymentMethod,
        bankAccountId:
          paymentStatus === "Pending" || paymentMethod === "Cash" ? "" : resolvedBankId,
        dateOfPayment,
        payingName: (values.payingName || "").trim() || customerName,
        contactNumber: (values.contactNumber || "").trim(),
        whoReceivedPayment: matchedReceived,
        remarks: (values.remarks || "").trim(),
      });
    }

    if (parsedRows.length === 0) {
      setFormError("No non-empty rows found to parse.");
      return;
    }

    setRows((prev) => (append ? [...prev, ...parsedRows] : parsedRows));
    setRawPaste("");
    pushToast({
      type: "info",
      title: `Loaded ${parsedRows.length} row${parsedRows.length === 1 ? "" : "s"} into editor`,
      description: hasHeader
        ? "Columns matched automatically from your Excel headers. Review and click Save All."
        : "Review any highlighted cells below and click Save All.",
    });
  };

  const updateRow = (rowId: string, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row._rowId !== rowId) return row;
        const next: DraftRow = { ...row, ...patch };

        // Keep dependent fields coherent when rate or status changes
        if (patch.customerName !== undefined && (!row.payingName || row.payingName === row.customerName)) {
          next.payingName = patch.customerName;
        }
        if (patch.paymentStatus !== undefined) {
          const st = patch.paymentStatus;
          if (st === "Paid") {
            next.paidAmount = next.rate;
            next.refundAmount = 0;
            if (next.paymentMethod === "None") next.paymentMethod = defaults.paymentMethod;
            if (!next.dateOfPayment) next.dateOfPayment = next.dateOfBooking;
            if (!next.whoReceivedPayment) {
              next.whoReceivedPayment =
                defaults.whoReceivedPayment || next.whoBooked || knownStaff[0] || "";
            }
          } else if (st === "Pending") {
            next.paidAmount = 0;
            next.refundAmount = 0;
            next.paymentMethod = "None";
            next.bankAccountId = "";
            next.dateOfPayment = "";
            next.whoReceivedPayment = "";
          } else if (st === "Partially Paid") {
            next.refundAmount = 0;
            if (next.paidAmount <= 0 || next.paidAmount >= next.rate) {
              next.paidAmount = Math.max(1, Math.round(next.rate / 2));
            }
            if (next.paymentMethod === "None") next.paymentMethod = defaults.paymentMethod;
            if (!next.dateOfPayment) next.dateOfPayment = next.dateOfBooking;
            if (!next.whoReceivedPayment) {
              next.whoReceivedPayment =
                defaults.whoReceivedPayment || next.whoBooked || knownStaff[0] || "";
            }
          } else if (st === "Refund") {
            next.paidAmount = 0;
            if (!next.refundAmount || next.refundAmount <= 0 || next.refundAmount > next.rate) {
              next.refundAmount = next.rate;
            }
            if (next.paymentMethod === "None") next.paymentMethod = defaults.paymentMethod;
            if (!next.dateOfPayment) next.dateOfPayment = next.dateOfBooking;
            if (!next.whoReceivedPayment) {
              next.whoReceivedPayment =
                defaults.whoReceivedPayment || next.whoBooked || knownStaff[0] || "";
            }
          }
        }
        if (patch.rate !== undefined) {
          if (next.paymentStatus === "Paid") next.paidAmount = next.rate;
          if (next.paymentStatus === "Refund") next.refundAmount = next.rate;
          if (next.paymentStatus === "Partially Paid") {
            next.paidAmount = Math.min(next.paidAmount, Math.max(0, next.rate - 1));
          }
        }
        if (patch.paymentMethod !== undefined) {
          if (patch.paymentMethod === "Cash" || patch.paymentMethod === "None") {
            next.bankAccountId = "";
          } else if (!next.bankAccountId) {
            if (patch.paymentMethod === "eSewa") {
              const esewaAcc = state.bankAccounts.find((b) => b.accountType === "eSewa");
              next.bankAccountId = esewaAcc?.id || defaults.bankAccountId || defaultBankAccount?.id || "";
            } else {
              next.bankAccountId = defaults.bankAccountId || defaultBankAccount?.id || "";
            }
          }
        }

        return next;
      })
    );
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r._rowId !== rowId));
  };

  const handleApplyDefaults = () => {
    setRows((prev) =>
      prev.map((row) => {
        const isPending = row.paymentStatus === "Pending";
        const nextMethod: PaymentMethod = isPending
          ? "None"
          : row.paymentMethod === "None"
          ? defaults.paymentMethod
          : row.paymentMethod;
        const needsBank = !isPending && nextMethod !== "Cash" && nextMethod !== "None";
        return {
          ...row,
          dateOfBooking: ISO_DATE_REGEX.test(row.dateOfBooking)
            ? row.dateOfBooking
            : defaults.dateOfBooking || selectedDate,
          whoBooked:
            row.whoBooked.trim() && row.whoBooked.trim().toLowerCase() !== "admin"
              ? row.whoBooked
              : defaults.whoBooked,
          whoReceivedPayment: isPending
            ? ""
            : row.whoReceivedPayment.trim() &&
              row.whoReceivedPayment.trim().toLowerCase() !== "admin"
            ? row.whoReceivedPayment
            : defaults.whoReceivedPayment || defaults.whoBooked,
          paymentMethod: nextMethod,
          bankAccountId: needsBank
            ? row.bankAccountId || defaults.bankAccountId || defaultBankAccount?.id || ""
            : "",
          dateOfPayment: isPending
            ? ""
            : row.dateOfPayment || row.dateOfBooking || defaults.dateOfBooking,
        };
      })
    );
    pushToast({ type: "info", title: "Defaults applied to blank fields" });
  };

  const handleAutoFillTicketNumbers = () => {
    const used = new Set<string>([
      ...state.tickets.map((t) => t.ticketNumber),
      ...rows
        .map((r) => r.ticketNumber.trim())
        .filter((n) => TICKET_DIGITS_REGEX.test(n)),
    ]);

    setRows((prev) =>
      prev.map((row) => {
        if (TICKET_DIGITS_REGEX.test(row.ticketNumber.trim())) return row;
        const nextNum = generateSuggestedTicketNumber(
          Array.from(used),
          row.dateOfBooking || selectedDate
        );
        used.add(nextNum);
        return { ...row, ticketNumber: nextNum };
      })
    );
    pushToast({ type: "info", title: "Missing ticket numbers auto-generated" });
  };

  const handleCopyHeaders = async () => {
    try {
      await navigator.clipboard.writeText(TEMPLATE_HEADERS.join("\t"));
      pushToast({
        type: "success",
        title: "Excel headers copied",
        description: "Paste into Row 1 of your Excel or Google Sheet.",
      });
    } catch {
      pushToast({
        type: "warning",
        title: "Clipboard blocked",
        description: "Use Download Excel Template instead.",
      });
    }
  };

  const downloadExcelWorkbook = async (mode: "sample" | "blank") => {
    try {
      const dateParam = encodeURIComponent(defaults.dateOfBooking || selectedDate);
      const res = await fetch(
        `/api/tickets/excel-template?mode=${mode}&date=${dateParam}`,
        { method: "GET", credentials: "include" }
      );
      if (!res.ok) {
        pushToast({
          type: "error",
          title: "Excel download failed",
          description: "Please sign in again or retry.",
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        mode === "blank"
          ? `ticket-entry-blank-${defaults.dateOfBooking || selectedDate}.xlsx`
          : `ticket-entry-sample-with-dropdowns-${defaults.dateOfBooking || selectedDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast({
        type: "success",
        title:
          mode === "sample"
            ? "Excel Sample (.xlsx) downloaded"
            : "Blank Excel (.xlsx) downloaded",
        description:
          "Includes built-in Excel dropdowns for Destinations, Staff, Payment Status, Payment Method, and Bank / eSewa.",
      });
    } catch {
      pushToast({
        type: "error",
        title: "Network error downloading Excel file",
      });
    }
  };

  // Dynamic sample rows using user's own saved locations/staff/banks if available (zero hardcoded cities)
  const sampleRows = useMemo(() => {
    const d = defaults.dateOfBooking || selectedDate;
    const dateCompact = d.replace(/-/g, "");
    const loc1 = knownLocations[0] || "Departure City";
    const loc2 = knownLocations[1] || "Destination City";
    const staff1 = knownStaff[0] || "Staff Name";
    const staff2 = knownStaff[1] || staff1;
    const esewaBank =
      state.bankAccounts.find((b) => b.accountType === "eSewa")?.name ||
      defaultBankAccount?.name ||
      "Bank / eSewa";
    return [
      [
        d,
        `${dateCompact}01`,
        "Sample Passenger 1",
        loc1,
        loc2,
        4500,
        "Paid",
        4500,
        "Cash",
        "",
        staff1,
        staff1,
        "9800000001",
        "Sample Passenger 1",
        d,
        "Full cash payment",
      ],
      [
        d,
        `${dateCompact}02`,
        "Sample Passenger 2",
        loc2,
        loc1,
        6000,
        "Partially Paid",
        3000,
        "eSewa",
        esewaBank,
        staff1,
        staff2,
        "9800000002",
        "Sample Passenger 2",
        d,
        "Half paid via eSewa",
      ],
      [
        d,
        `${dateCompact}03`,
        "Sample Passenger 3",
        loc1,
        loc2,
        5200,
        "Pending",
        0,
        "",
        "",
        staff1,
        "",
        "9800000003",
        "Sample Passenger 3",
        "",
        "Pay before boarding",
      ],
    ];
  }, [defaults.dateOfBooking, selectedDate, knownLocations, knownStaff, state.bankAccounts, defaultBankAccount]);

  // Validate every row live (including intra-batch duplicates & DB duplicates)
  const rowValidations = useMemo(() => {
    const batchCount = new Map<string, number>();
    for (const r of rows) {
      const no = r.ticketNumber.trim();
      if (no) batchCount.set(no, (batchCount.get(no) || 0) + 1);
    }

    return rows.map((r) => {
      const errors: string[] = [];
      const no = r.ticketNumber.trim();
      if (!ISO_DATE_REGEX.test(r.dateOfBooking)) errors.push("Invalid booking date");
      if (!TICKET_DIGITS_REGEX.test(no)) {
        errors.push("Ticket No. must be 6–15 digits");
      } else if (existingTicketNumbers.has(no)) {
        errors.push("Ticket No. already exists in DB");
      } else if ((batchCount.get(no) || 0) > 1) {
        errors.push("Duplicate Ticket No. in this batch");
      }
      if (!r.customerName.trim()) errors.push("Passenger name required");
      if (!r.fromLocation.trim() || !r.toLocation.trim()) errors.push("From & To required");
      if (r.rate <= 0) errors.push("Rate must be > Rs. 0");
      if (!r.whoBooked.trim() || r.whoBooked.trim().toLowerCase() === "admin") {
        errors.push("Select Who Booked");
      }
      if (r.paymentStatus !== "Pending") {
        if (r.paymentMethod === "None") errors.push("Select Payment Method");
        if (
          !r.whoReceivedPayment.trim() ||
          r.whoReceivedPayment.trim().toLowerCase() === "admin"
        ) {
          errors.push("Select Who Received");
        }
      }
      if (
        r.paymentStatus === "Partially Paid" &&
        (r.paidAmount <= 0 || r.paidAmount >= r.rate)
      ) {
        errors.push("Partial amount must be > 0 and < Rate");
      }
      if (
        r.paymentStatus === "Refund" &&
        ((r.refundAmount ?? 0) <= 0 || (r.refundAmount ?? 0) > r.rate)
      ) {
        errors.push("Refund amount must be > 0 and <= Rate");
      }
      return errors;
    });
  }, [rows, existingTicketNumbers]);

  const invalidCount = rowValidations.filter((errs) => errs.length > 0).length;

  const batchSummary = useMemo(() => {
    let activeSales = 0;
    let cashIn = 0;
    let bankIn = 0;
    let pendingDue = 0;
    let refunds = 0;

    for (const r of rows) {
      if (r.paymentStatus === "Refund") {
        refunds += r.refundAmount || r.rate || 0;
      } else {
        activeSales += r.rate || 0;
        const paid =
          r.paymentStatus === "Paid"
            ? r.rate
            : r.paymentStatus === "Pending"
            ? 0
            : r.paidAmount || 0;
        pendingDue += Math.max(0, (r.rate || 0) - paid);
        if (paid > 0) {
          if (r.paymentMethod === "Cash") cashIn += paid;
          else if (r.paymentMethod !== "None") bankIn += paid;
        }
      }
    }
    return { activeSales, cashIn, bankIn, pendingDue, refunds };
  }, [rows]);

  const handleSaveAll = async () => {
    setFormError(null);
    if (rows.length === 0) {
      setFormError("Add or paste at least one ticket row first.");
      return;
    }
    if (invalidCount > 0) {
      setFormError(
        `Please fix the ${invalidCount} highlighted row${invalidCount === 1 ? "" : "s"} before saving.`
      );
      return;
    }

    const payload: AddTicketInput[] = rows.map((r) => ({
      dateOfBooking: r.dateOfBooking,
      ticketNumber: r.ticketNumber.trim(),
      customerName: r.customerName.trim(),
      fromLocation: r.fromLocation.trim(),
      toLocation: r.toLocation.trim(),
      rate: r.rate,
      paidAmount:
        r.paymentStatus === "Paid"
          ? r.rate
          : r.paymentStatus === "Partially Paid"
          ? r.paidAmount
          : 0,
      refundAmount:
        r.paymentStatus === "Refund" ? r.refundAmount || r.rate : 0,
      whoBooked: r.whoBooked.trim(),
      paymentStatus: r.paymentStatus,
      paymentMethod: r.paymentStatus === "Pending" ? "None" : r.paymentMethod,
      bankAccountId:
        r.paymentStatus === "Pending" || r.paymentMethod === "Cash"
          ? undefined
          : r.bankAccountId || defaultBankAccount?.id,
      dateOfPayment:
        r.paymentStatus === "Pending" ? "" : r.dateOfPayment || r.dateOfBooking,
      payingName: (r.payingName || r.customerName).trim(),
      contactNumber: r.contactNumber.trim(),
      whoReceivedPayment:
        r.paymentStatus === "Pending" ? "" : r.whoReceivedPayment.trim(),
      remarks: (r.remarks || "").trim(),
    }));

    const savedCount = await addTicketsBulk(payload, saveNewLocations);
    if (savedCount > 0) {
      setRows([]);
      setRawPaste("");
      onImportSuccess?.();
    }
  };

  return (
    <div className="stack-20">
      {/* STEP 1: BATCH DEFAULTS */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon-badge">
              <FileSpreadsheet size={18} />
            </div>
            <div>
              <h2 className="card-title">Bulk Ticket Entry — Copy &amp; Paste from Excel</h2>
              <p className="card-subtitle">
                Copy rows from Excel or Google Sheets, paste below, review/edit any cell, and save all tickets in one click
              </p>
            </div>
          </div>
          <div className="page-actions">
            <button
              type="button"
              id="download-excel-sample-btn"
              className="btn btn-primary btn-sm"
              onClick={() => void downloadExcelWorkbook("sample")}
            >
              <Download size={14} /> Excel Sample (.xlsx)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void downloadExcelWorkbook("blank")}
            >
              <FileSpreadsheet size={14} /> Blank Excel (.xlsx)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleCopyHeaders()}
            >
              <Copy size={14} /> Copy Headers
            </button>
          </div>
        </div>

        <div className="card-body stack-16">
          {formError && (
            <div className="callout callout-danger" role="alert">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{formError}</span>
            </div>
          )}

          {/* EXCEL SAMPLE & FORMAT GUIDE (So staff never make formatting mistakes!) */}
          <div className="excel-sample-box">
            <div className="excel-sample-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <BookOpen size={16} color="var(--brand-primary)" />
                <span style={{ fontWeight: 800, fontSize: 13.5, color: "var(--brand-navy)" }}>
                  Excel Format Sample Guide (Columns A–P)
                </span>
                <span className="badge badge-green">Dropdowns Built Into .xlsx</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                aria-expanded={showSampleGuide}
                onClick={() => setShowSampleGuide((v) => !v)}
              >
                {showSampleGuide ? (
                  <>
                    <ChevronUp size={14} /> Hide Sample
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} /> Show Sample
                  </>
                )}
              </button>
            </div>

            {showSampleGuide && (
              <div style={{ marginTop: 10 }}>
                <div className="table-wrap" style={{ borderRadius: 9, border: "1px solid var(--border-input)", background: "#ffffff" }}>
                  <table className="excel-sample-table">
                    <thead>
                      <tr className="excel-col-letters">
                        <th></th>
                        {TEMPLATE_HEADERS.map((_, idx) => (
                          <th key={idx}>{String.fromCharCode(65 + idx)}</th>
                        ))}
                      </tr>
                      <tr>
                        <th className="excel-row-num">1</th>
                        {TEMPLATE_HEADERS.map((h) => {
                          const req = [
                            "Ticket Number",
                            "Passenger Name",
                            "From",
                            "To",
                            "Rate",
                          ].includes(h);
                          return (
                            <th key={h}>
                              {h}
                              {req && <span className="field-req"> *</span>}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="excel-rule-row">
                        <td className="excel-row-num">Rule</td>
                        <td>YYYY-MM-DD or DD/MM/YYYY</td>
                        <td>6–15 digits (unique)</td>
                        <td>Full name</td>
                        <td>Departure city</td>
                        <td>Destination city</td>
                        <td>Number &gt; 0</td>
                        <td>Paid / Pending / Partially Paid / Refund (Dropdown)</td>
                        <td>Amount for Partial/Refund</td>
                        <td>Cash / Bank Transfer / QR Payment / eSewa (Dropdown)</td>
                        <td>Bank / eSewa Account (Dropdown)</td>
                        <td>Staff name (Dropdown)</td>
                        <td>Staff name (Dropdown)</td>
                        <td>Optional phone</td>
                        <td>Defaults to Passenger</td>
                        <td>Defaults to Booking Date</td>
                        <td>Seat / note</td>
                      </tr>
                      {sampleRows.map((sRow, rIdx) => (
                        <tr key={rIdx}>
                          <td className="excel-row-num">{rIdx + 2}</td>
                          {sRow.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={cIdx === 1 || cIdx === 5 || cIdx === 7 || cIdx === 12 ? "mono" : undefined}
                            >
                              {cell === "" ? <span style={{ color: "var(--text-muted)" }}>—</span> : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <span>
                    <strong>Quick Entry Tip:</strong> You can also paste just the 5 required columns (
                    <code>Ticket Number</code>, <code>Passenger Name</code>, <code>From</code>,{" "}
                    <code>To</code>, <code>Rate</code>) — everything else fills from{" "}
                    <strong>Batch Defaults</strong> below.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Batch Defaults */}
          <div className="form-section">
            <div className="form-section-title">
              1. Batch Defaults (Used automatically for any blank Excel columns)
            </div>
            <div className="form-grid-3">
              <div className="field">
                <label className="field-label" htmlFor="bulk-def-date">
                  Default Booking Date
                </label>
                <input
                  id="bulk-def-date"
                  type="date"
                  className="input"
                  value={defaults.dateOfBooking}
                  onChange={(e) =>
                    setDefaults((d) => ({ ...d, dateOfBooking: e.target.value }))
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bulk-def-status">
                  Default Payment Status
                </label>
                <select
                  id="bulk-def-status"
                  className="select"
                  value={defaults.paymentStatus}
                  onChange={(e) =>
                    setDefaults((d) => ({
                      ...d,
                      paymentStatus: e.target.value as PaymentStatus,
                    }))
                  }
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Refund">Refund</option>
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bulk-def-method">
                  Default Payment Method
                </label>
                <select
                  id="bulk-def-method"
                  className="select"
                  value={defaults.paymentMethod}
                  onChange={(e) => {
                    const next = e.target.value as Exclude<PaymentMethod, "None">;
                    let nextBank = defaults.bankAccountId || defaultBankAccount?.id || "";
                    if (next === "eSewa") {
                      const esewaAcc = state.bankAccounts.find((b) => b.accountType === "eSewa");
                      if (esewaAcc) nextBank = esewaAcc.id;
                    }
                    setDefaults((d) => ({ ...d, paymentMethod: next, bankAccountId: nextBank }));
                  }}
                >
                  <option value="Cash">Cash (Office Counter)</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="QR Payment">QR Payment</option>
                  <option value="eSewa">eSewa / Wallet</option>
                </select>
              </div>

              {defaults.paymentMethod !== "Cash" && (
                <div className="field">
                  <label className="field-label" htmlFor="bulk-def-bank">
                    Default Bank / eSewa Account
                  </label>
                  <select
                    id="bulk-def-bank"
                    className="select"
                    value={defaults.bankAccountId || defaultBankAccount?.id || ""}
                    onChange={(e) =>
                      setDefaults((d) => ({ ...d, bankAccountId: e.target.value }))
                    }
                  >
                    {state.bankAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.accountType})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <StaffSelect
                id="bulk-def-booked"
                label="Default Who Booked"
                value={defaults.whoBooked}
                onChange={(val) =>
                  setDefaults((d) => ({
                    ...d,
                    whoBooked: val,
                    whoReceivedPayment: d.whoReceivedPayment || val,
                  }))
                }
              />

              <StaffSelect
                id="bulk-def-received"
                label="Default Who Received"
                value={defaults.whoReceivedPayment}
                onChange={(val) =>
                  setDefaults((d) => ({ ...d, whoReceivedPayment: val }))
                }
              />
            </div>
          </div>

          {/* Step 2: Paste Box */}
          <div className="form-section">
            <div className="form-section-title">
              2. Paste Rows Directly From Excel or Google Sheets (Ctrl + V)
            </div>
            <div className="field">
              <label className="field-label" htmlFor="excel-paste-area">
                <span>
                  Paste cells here — works with or without headers (tabs or commas)
                </span>
              </label>
              <textarea
                id="excel-paste-area"
                className="textarea mono"
                rows={5}
                style={{ fontSize: 13, resize: "vertical" }}
                placeholder={
                  "Select rows in Excel and press Ctrl+V here...\nSupports full 15-column template OR quick columns like:\nTicket No | Passenger Name | From | To | Rate"
                }
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                onPaste={(e) => {
                  const clip = e.clipboardData.getData("text");
                  if (clip && clip.includes("\t")) {
                    e.preventDefault();
                    parsePastedText(clip, rows.length > 0);
                  }
                }}
              />
              <span className="field-helper">
                Tip: Copy directly from Excel (<code>Ctrl+C</code>) and press <code>Ctrl+V</code>{" "}
                in the box above — rows load straight into the editable table below!
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                flexWrap: "wrap",
                marginTop: 12,
              }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  id="parse-excel-btn"
                  className="btn btn-primary btn-sm"
                  disabled={!rawPaste.trim()}
                  onClick={() => parsePastedText(rawPaste, rows.length > 0)}
                >
                  <ClipboardPaste size={14} />{" "}
                  {rows.length > 0 ? "Append Pasted Rows" : "Load Into Table"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setRows((prev) => [...prev, makeBlankRow()])}
                >
                  <Plus size={14} /> Add Blank Row
                </button>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Up to 200 tickets per batch
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 3: EDITABLE PREVIEW SPREADSHEET TABLE */}
      {rows.length > 0 && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                3. Review &amp; Fill Ticket Details ({rows.length} row
                {rows.length === 1 ? "" : "s"})
              </h2>
              <p className="card-subtitle">
                {invalidCount === 0 ? (
                  <span style={{ color: "var(--green-text)", fontWeight: 700 }}>
                    All {rows.length} rows are valid and ready to save to MongoDB.
                  </span>
                ) : (
                  <span style={{ color: "var(--red-text)", fontWeight: 700 }}>
                    {invalidCount} row{invalidCount === 1 ? "" : "s"} need attention before saving.
                  </span>
                )}
              </p>
            </div>

            <div className="page-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleApplyDefaults}
              >
                <Wand2 size={14} /> Apply Defaults
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAutoFillTicketNumbers}
              >
                <Sparkles size={14} /> Auto Ticket Nos.
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setRows((prev) => [...prev, makeBlankRow()])}
              >
                <Plus size={14} /> Row
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: "var(--red-text)" }}
                onClick={() => {
                  if (window.confirm(`Clear all ${rows.length} draft rows?`)) {
                    setRows([]);
                  }
                }}
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="table bulk-grid-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Status</th>
                  <th>Booking Date *</th>
                  <th>Ticket No. *</th>
                  <th>Passenger Name *</th>
                  <th>From *</th>
                  <th>To *</th>
                  <th>Rate (Rs.) *</th>
                  <th>Payment *</th>
                  <th>Paid / Refund</th>
                  <th>Method</th>
                  <th>Bank / eSewa</th>
                  <th>Who Booked *</th>
                  <th>Who Received</th>
                  <th>Contact</th>
                  <th>Paying Name</th>
                  <th>Remarks</th>
                  <th style={{ textAlign: "right" }}>Del</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const errs = rowValidations[idx] || [];
                  const isPending = row.paymentStatus === "Pending";
                  const needsBank =
                    !isPending && row.paymentMethod !== "Cash" && row.paymentMethod !== "None";

                  const fromOptions = Array.from(
                    new Set([...knownLocations, row.fromLocation].filter(Boolean))
                  );
                  const toOptions = Array.from(
                    new Set([...knownLocations, row.toLocation].filter(Boolean))
                  );
                  const staffOpts = Array.from(
                    new Set(
                      [...knownStaff, row.whoBooked, row.whoReceivedPayment].filter(
                        (s) => s && s.trim().toLowerCase() !== "admin"
                      )
                    )
                  );

                  return (
                    <tr
                      key={row._rowId}
                      style={{
                        background: errs.length > 0 ? "#fff6f6" : undefined,
                      }}
                    >
                      <td className="mono" style={{ fontWeight: 700, color: "var(--text-muted)" }}>
                        {idx + 1}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {errs.length === 0 ? (
                          <span className="badge badge-green">
                            <CheckCircle2 size={12} /> Ready
                          </span>
                        ) : (
                          <span
                            className="badge badge-red"
                            title={errs.join(" · ")}
                            style={{ cursor: "help" }}
                          >
                            <AlertCircle size={12} /> {errs[0]}
                          </span>
                        )}
                      </td>
                      <td>
                        <input
                          type="date"
                          className="bulk-cell-input"
                          aria-label={`Row ${idx + 1} Booking Date`}
                          value={row.dateOfBooking}
                          onChange={(e) =>
                            updateRow(row._rowId, { dateOfBooking: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={15}
                          className="bulk-cell-input mono"
                          style={{ minWidth: 122 }}
                          placeholder="6–15 digits"
                          aria-label={`Row ${idx + 1} Ticket Number`}
                          value={row.ticketNumber}
                          onChange={(e) =>
                            updateRow(row._rowId, {
                              ticketNumber: e.target.value.replace(/\D/g, "").slice(0, 15),
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="bulk-cell-input"
                          style={{ minWidth: 145 }}
                          placeholder="Passenger name"
                          aria-label={`Row ${idx + 1} Passenger Name`}
                          value={row.customerName}
                          onChange={(e) =>
                            updateRow(row._rowId, { customerName: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          list={`bulk-loc-from-${row._rowId}`}
                          className="bulk-cell-input"
                          style={{ minWidth: 120 }}
                          placeholder="From city"
                          aria-label={`Row ${idx + 1} From Location`}
                          value={row.fromLocation}
                          onChange={(e) =>
                            updateRow(row._rowId, { fromLocation: e.target.value })
                          }
                        />
                        <datalist id={`bulk-loc-from-${row._rowId}`}>
                          {fromOptions.map((loc) => (
                            <option key={loc} value={loc} />
                          ))}
                        </datalist>
                      </td>
                      <td>
                        <input
                          type="text"
                          list={`bulk-loc-to-${row._rowId}`}
                          className="bulk-cell-input"
                          style={{ minWidth: 120 }}
                          placeholder="To city"
                          aria-label={`Row ${idx + 1} To Location`}
                          value={row.toLocation}
                          onChange={(e) =>
                            updateRow(row._rowId, { toLocation: e.target.value })
                          }
                        />
                        <datalist id={`bulk-loc-to-${row._rowId}`}>
                          {toOptions.map((loc) => (
                            <option key={loc} value={loc} />
                          ))}
                        </datalist>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          className="bulk-cell-input num"
                          style={{ minWidth: 92 }}
                          placeholder="0"
                          aria-label={`Row ${idx + 1} Rate`}
                          value={row.rate || ""}
                          onChange={(e) =>
                            updateRow(row._rowId, {
                              rate: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="bulk-cell-select"
                          aria-label={`Row ${idx + 1} Payment Status`}
                          value={row.paymentStatus}
                          onChange={(e) =>
                            updateRow(row._rowId, {
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                        >
                          <option value="Paid">Paid</option>
                          <option value="Pending">Pending</option>
                          <option value="Partially Paid">Partial</option>
                          <option value="Refund">Refund</option>
                        </select>
                      </td>
                      <td>
                        {row.paymentStatus === "Partially Paid" ? (
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, row.rate - 1)}
                            className="bulk-cell-input num"
                            style={{ minWidth: 88 }}
                            aria-label={`Row ${idx + 1} Partial Paid Amount`}
                            value={row.paidAmount || ""}
                            onChange={(e) =>
                              updateRow(row._rowId, {
                                paidAmount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        ) : row.paymentStatus === "Refund" ? (
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, row.rate)}
                            className="bulk-cell-input num"
                            style={{ minWidth: 88 }}
                            aria-label={`Row ${idx + 1} Refund Amount`}
                            value={row.refundAmount || ""}
                            onChange={(e) =>
                              updateRow(row._rowId, {
                                refundAmount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        ) : (
                          <span className="num" style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {row.paymentStatus === "Paid" ? formatNPR(row.rate, false) : "0"}
                          </span>
                        )}
                      </td>
                      <td>
                        <select
                          className="bulk-cell-select"
                          disabled={isPending}
                          aria-label={`Row ${idx + 1} Payment Method`}
                          value={isPending ? "None" : row.paymentMethod}
                          onChange={(e) =>
                            updateRow(row._rowId, {
                              paymentMethod: e.target.value as PaymentMethod,
                            })
                          }
                        >
                          {isPending ? (
                            <option value="None">—</option>
                          ) : (
                            <>
                              <option value="Cash">Cash</option>
                              <option value="Bank Transfer">Bank</option>
                              <option value="QR Payment">QR</option>
                              <option value="eSewa">eSewa</option>
                            </>
                          )}
                        </select>
                      </td>
                      <td>
                        {needsBank ? (
                          <select
                            className="bulk-cell-select"
                            style={{ minWidth: 135 }}
                            aria-label={`Row ${idx + 1} Bank Account`}
                            value={row.bankAccountId || defaultBankAccount?.id || ""}
                            onChange={(e) =>
                              updateRow(row._rowId, { bankAccountId: e.target.value })
                            }
                          >
                            {state.bankAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>—</span>
                        )}
                      </td>
                      <td>
                        <select
                          className="bulk-cell-select"
                          style={{ minWidth: 125 }}
                          aria-label={`Row ${idx + 1} Who Booked`}
                          value={
                            row.whoBooked.toLowerCase() === "admin" ? "" : row.whoBooked
                          }
                          onChange={(e) =>
                            updateRow(row._rowId, { whoBooked: e.target.value })
                          }
                        >
                          <option value="">Select staff...</option>
                          {staffOpts.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="bulk-cell-select"
                          style={{ minWidth: 125 }}
                          disabled={isPending}
                          aria-label={`Row ${idx + 1} Who Received`}
                          value={
                            isPending || row.whoReceivedPayment.toLowerCase() === "admin"
                              ? ""
                              : row.whoReceivedPayment
                          }
                          onChange={(e) =>
                            updateRow(row._rowId, { whoReceivedPayment: e.target.value })
                          }
                        >
                          <option value="">{isPending ? "—" : "Select staff..."}</option>
                          {staffOpts.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="tel"
                          className="bulk-cell-input mono"
                          style={{ minWidth: 112 }}
                          placeholder="98XXXXXXXX"
                          aria-label={`Row ${idx + 1} Contact`}
                          value={row.contactNumber}
                          onChange={(e) =>
                            updateRow(row._rowId, { contactNumber: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="bulk-cell-input"
                          style={{ minWidth: 130 }}
                          placeholder="Same as passenger"
                          aria-label={`Row ${idx + 1} Paying Name`}
                          value={row.payingName}
                          onChange={(e) =>
                            updateRow(row._rowId, { payingName: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="bulk-cell-input"
                          style={{ minWidth: 140 }}
                          placeholder="Seat / note"
                          aria-label={`Row ${idx + 1} Remarks`}
                          value={row.remarks || ""}
                          onChange={(e) =>
                            updateRow(row._rowId, { remarks: e.target.value })
                          }
                        />
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="action-icon-btn delete"
                          title="Remove row"
                          aria-label={`Remove row ${idx + 1}`}
                          onClick={() => removeRow(row._rowId)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="card-body stack-14" style={{ borderTop: "1px solid var(--border-light)" }}>
            {/* Live Ledger Impact Summary */}
            <div className="callout callout-info">
              <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13 }}>
                <span>
                  Sales: <strong>{formatNPR(batchSummary.activeSales)}</strong>
                </span>
                <span>
                  Cash Ledger:{" "}
                  <strong style={{ color: "var(--green-text)" }}>
                    +{formatNPR(batchSummary.cashIn)}
                  </strong>
                </span>
                <span>
                  Bank / eSewa:{" "}
                  <strong style={{ color: "var(--blue-text)" }}>
                    +{formatNPR(batchSummary.bankIn)}
                  </strong>
                </span>
                {batchSummary.pendingDue > 0 && (
                  <span>
                    Pending Due:{" "}
                    <strong style={{ color: "var(--amber-text)" }}>
                      {formatNPR(batchSummary.pendingDue)}
                    </strong>
                  </span>
                )}
                {batchSummary.refunds > 0 && (
                  <span>
                    Refunds:{" "}
                    <strong style={{ color: "var(--red-text)" }}>
                      −{formatNPR(batchSummary.refunds)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
                flexWrap: "wrap",
              }}
            >
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={saveNewLocations}
                  onChange={(e) => setSaveNewLocations(e.target.checked)}
                />
                Automatically save any new From / To cities into Destinations directory
              </label>

              <button
                type="button"
                id="save-bulk-tickets-btn"
                className="btn btn-primary"
                disabled={isSaving || invalidCount > 0}
                onClick={() => void handleSaveAll()}
              >
                <Save size={15} />
                {isSaving
                  ? "Saving Batch..."
                  : invalidCount > 0
                  ? `Fix ${invalidCount} Row${invalidCount === 1 ? "" : "s"} to Save`
                  : `Save All ${rows.length} Ticket${rows.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
