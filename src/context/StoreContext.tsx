"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AppSettings,
  AuthUser,
  BankAccount,
  BankAccountType,
  PaymentMethod,
  PaymentStatus,
  StoreState,
  SystemBalanceEntry,
  Ticket,
  ToastMessage,
  TransactionCategory,
  TransactionType,
} from "@/types";
import { createId, formatDDMMYYYY, formatNPR } from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const EMPTY_STATE: StoreState = {
  tickets: [],
  transactions: [],
  bankAccounts: [],
  staff: [],
  locations: [],
  systemBalances: [],
  dailyClosings: [],
  auditLogs: [],
  settings: {
    companyName: "Best Mid-West Tours & Travels Pvt. Ltd",
    companyTagline: "Ticket Sales, Payment & Daily Cash Ledger System",
  },
};

export interface BankAccountSummary {
  account: BankAccount;
  openingBalance: number;
  ticketDeposits: number;
  cashToBankDeposits: number;
  otherDeposits: number;
  totalDeposits: number;
  totalWithdrawals: number;
  closingBalance: number;
}

export interface BankSummary {
  openingBalance: number;
  totalDeposits: number;
  ticketBankDeposits: number;
  cashToBankDeposits: number;
  otherBankDeposits: number;
  totalWithdrawals: number;
  closingBalance: number;
}

export interface DailyCashSummary {
  date: string;
  openingCash: number;
  ticketCashIn: number;
  otherCashIn: number;
  totalCashIn: number;
  expenseCashOut: number;
  cashToBankTransfer: number;
  totalCashOut: number;
  expectedClosingCash: number;
  actualClosingCash: number | null;
  variance: number | null;
  remarks: string;
  closedBy?: string;
  closedAt?: string;
  isClosed: boolean;
  isLocked: boolean;
}

export interface AddTicketInput {
  dateOfBooking: string;
  ticketNumber: string;
  customerName: string;
  fromLocation: string;
  toLocation: string;
  rate: number;
  paidAmount: number;
  refundAmount?: number;
  whoBooked: string;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  bankAccountId?: string;
  dateOfPayment: string;
  payingName: string;
  contactNumber: string;
  whoReceivedPayment: string;
  remarks?: string;
}

export interface RecordPaymentInput {
  amount: number;
  paymentMethod: Exclude<PaymentMethod, "None">;
  bankAccountId?: string;
  dateOfPayment: string;
  payingName: string;
  whoReceivedPayment: string;
  remarks?: string;
  referenceNo?: string;
}

export interface RefundTicketInput {
  amount: number;
  refundMethod: Exclude<PaymentMethod, "None">;
  bankAccountId?: string;
  refundDate: string;
  handledBy: string;
  referenceNo?: string;
  remarks?: string;
}

export interface AddTransactionInput {
  date: string;
  type: TransactionType;
  category: TransactionCategory;
  amount: number;
  remarks: string;
  personName: string;
  referenceNo?: string;
  bankAccountId?: string;
  paymentMethod?: PaymentMethod;
}

export interface AddBankAccountInput {
  name: string;
  accountType: BankAccountType;
  accountNumber: string;
  branchOrProvider: string;
  openingBalance: number;
  openingDate: string;
  isDefault?: boolean;
}

export interface AddStaffInput {
  name: string;
  designation?: string;
  phone?: string;
}

export interface AddLocationInput {
  name: string;
  code?: string;
}

interface StoreContextValue {
  state: StoreState;
  user: AuthUser | null;
  isLoading: boolean;
  isSaving: boolean;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  calendarMode: "AD" | "BS";
  toggleCalendarMode: () => void;
  formatDisplayDate: (isoDate: string) => string;
  formatLocationCode: (locationName: string) => string;
  formatRoute: (from: string, to: string, sep?: string) => string;
  knownLocations: string[];
  knownStaff: string[];
  defaultBankAccount: BankAccount | null;
  bankAccountSummaries: BankAccountSummary[];
  bankSummary: BankSummary;
  getDailyCashSummary: (date: string) => DailyCashSummary;
  latestSystemBalance: SystemBalanceEntry | null;
  pendingTicketsCount: number;
  totalPendingReceivables: number;
  refreshData: () => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  updateCompanySettings: (settings: AppSettings) => Promise<boolean>;
  addStaff: (input: AddStaffInput) => Promise<boolean>;
  updateStaff: (id: string, input: AddStaffInput) => Promise<boolean>;
  deleteStaff: (id: string) => Promise<boolean>;
  addLocation: (input: AddLocationInput) => Promise<boolean>;
  updateLocation: (id: string, input: AddLocationInput) => Promise<boolean>;
  deleteLocation: (id: string) => Promise<boolean>;
  addTicket: (input: AddTicketInput) => Promise<Ticket | null>;
  addTicketsBulk: (
    tickets: AddTicketInput[],
    saveNewLocations?: boolean
  ) => Promise<number>;
  updateTicket: (id: string, input: AddTicketInput) => Promise<boolean>;
  deleteTicket: (id: string) => Promise<boolean>;
  recordTicketPayment: (ticketId: string, payment: RecordPaymentInput) => Promise<boolean>;
  refundTicket: (ticketId: string, refund: RefundTicketInput) => Promise<boolean>;
  addTransaction: (input: AddTransactionInput) => Promise<boolean>;
  updateTransaction: (id: string, input: AddTransactionInput) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<boolean>;
  addBankAccount: (input: AddBankAccountInput) => Promise<boolean>;
  updateBankAccount: (id: string, partial: Partial<AddBankAccountInput>) => Promise<boolean>;
  deleteBankAccount: (id: string) => Promise<boolean>;
  addSystemBalance: (input: { date: string; amount: number; remarks: string }) => Promise<boolean>;
  editSystemBalance: (
    id: string,
    input: { amount: number; remarks: string; editNote: string }
  ) => Promise<boolean>;
  deleteSystemBalance: (id: string) => Promise<boolean>;
  saveDailyCashClosing: (input: {
    date: string;
    openingCash: number;
    actualClosingCash: number | null;
    remarks: string;
  }) => Promise<boolean>;
  toggleCashDayLock: (date: string, isLocked: boolean) => Promise<boolean>;
  exportBackupJSON: () => Promise<void>;
  importBackupJSON: (jsonStr: string) => Promise<boolean>;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
  searchModalOpen: boolean;
  setSearchModalOpen: (open: boolean) => void;
  confirmDialog: ConfirmDialogOptions | null;
  confirmAction: (opts: ConfirmDialogOptions) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

async function apiRequest<T>(
  url: string,
  options?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> {
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
      credentials: "include",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: json?.error || `Request failed (${res.status})`,
        status: res.status,
      };
    }
    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      error: "Network error communicating with backend.",
      status: 0,
    };
  }
}

export function StoreProvider({
  children,
  initialUser = null,
  initialState = null,
  initialDate,
}: {
  children: React.ReactNode;
  initialUser?: AuthUser | null;
  initialState?: StoreState | null;
  initialDate?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [state, setState] = useState<StoreState>(initialState ?? EMPTY_STATE);
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(
    () => initialDate || getTodayIso()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [calendarMode, setCalendarMode] = useState<"AD" | "BS">("AD");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogOptions | null>(null);
  const confirmResolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("bmwt_cal_mode");
      if (saved === "BS") {
        const id = setTimeout(() => setCalendarMode("BS"), 0);
        return () => clearTimeout(id);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleCalendarMode = useCallback(() => {
    setCalendarMode((prev) => {
      const next = prev === "AD" ? "BS" : "AD";
      try {
        window.localStorage.setItem("bmwt_cal_mode", next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const formatDisplayDate = useCallback(
    (isoDate: string): string => {
      if (!isoDate) return "—";
      return calendarMode === "BS" ? formatBSDate(isoDate) : formatDDMMYYYY(isoDate);
    },
    [calendarMode]
  );

  const confirmAction = useCallback((opts: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmDialog(opts);
    });
  }, []);

  const resolveConfirm = useCallback((ok: boolean) => {
    setConfirmDialog(null);
    if (confirmResolverRef.current) {
      confirmResolverRef.current(ok);
      confirmResolverRef.current = null;
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = createId("toast");
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshData = useCallback(async () => {
    const res = await apiRequest<{ user: AuthUser; state: StoreState }>(
      "/api/bootstrap",
      { method: "GET", cache: "no-store" }
    );
    if (!res.ok) {
      if (res.status === 401) {
        setUser(null);
      }
      setIsLoading(false);
      return;
    }
    setUser(res.data.user);
    setState(res.data.state);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/select" || pathname.startsWith("/vehicle")) return;
    if (!initialUser) return;
    const id = setTimeout(() => {
      void refreshData();
    }, 0);
    return () => clearTimeout(id);
  }, [pathname, initialUser, refreshData]);

  const logout = useCallback(async () => {
    await apiRequest("/api/auth/logout", { method: "POST" });
    setUser(null);
    setState(EMPTY_STATE);
    router.replace("/login");
  }, [router]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest<{ ok: boolean }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Password update failed", description: res.error });
        return false;
      }
      pushToast({
        type: "success",
        title: "Password updated",
        description: "Your new password is active immediately.",
      });
      return true;
    },
    [pushToast]
  );

  const updateCompanySettings = useCallback(
    async (settings: AppSettings): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest<{ settings: AppSettings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Settings save failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "Company settings saved to MongoDB" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Staff Directory CRUD (MongoDB-backed for <select> dropdowns)
  const addStaff = useCallback(
    async (input: AddStaffInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/staff", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add staff", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `Staff "${input.name}" added`,
        description: "Now available in Who Booked and Who Received Payment dropdowns.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateStaff = useCallback(
    async (id: string, input: AddStaffInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/staff/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Staff "${input.name}" updated` });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteStaff = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/staff/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Staff member removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Locations / Destinations CRUD (MongoDB-backed for From & To dropdowns)
  const addLocation = useCallback(
    async (input: AddLocationInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/locations", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add location", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `Location "${input.name}" added`,
        description: "Now available in From and To destination dropdowns.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateLocation = useCallback(
    async (id: string, input: AddLocationInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/locations/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Location "${input.name}" updated` });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteLocation = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/locations/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Location removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Dynamic route locations: MongoDB Locations directory + any historical ticket routes
  const knownLocations = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    const addUnique = (name?: string) => {
      const clean = (name || "").trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    };
    for (const loc of state.locations || []) addUnique(loc.name);
    for (const t of state.tickets) {
      addUnique(t.fromLocation);
      addUnique(t.toLocation);
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [state.locations, state.tickets]);

  const locationCodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of state.locations || []) {
      const cleanName = (loc.name || "").trim().toLowerCase();
      const cleanCode = (loc.code || "").trim().toUpperCase();
      if (cleanName && cleanCode) {
        map.set(cleanName, cleanCode);
      }
    }
    return map;
  }, [state.locations]);

  const formatLocationCode = useCallback(
    (locationName: string) => {
      const clean = (locationName || "").trim();
      if (!clean) return "";
      return locationCodeMap.get(clean.toLowerCase()) || clean;
    },
    [locationCodeMap]
  );

  const formatRoute = useCallback(
    (from: string, to: string, sep = " – ") => {
      return `${formatLocationCode(from)}${sep}${formatLocationCode(to)}`;
    },
    [formatLocationCode]
  );

  // Dynamic Staff Dropdown options: strictly MongoDB Staff directory (never injects "Admin")
  const knownStaff = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const s of state.staff) {
      const clean = (s.name || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (key === "admin") continue;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return list;
  }, [state.staff]);

  const bankAccountSummaries = useMemo<BankAccountSummary[]>(() => {
    const defaultId =
      state.bankAccounts.find((b) => b.isDefault)?.id ?? state.bankAccounts[0]?.id;

    return state.bankAccounts.map((account) => {
      let priorDeposits = 0;
      let priorWithdrawals = 0;
      let ticketDeposits = 0;
      let cashToBankDeposits = 0;
      let otherDeposits = 0;
      let totalWithdrawals = 0;

      for (const tx of state.transactions) {
        if (selectedDate && tx.date > selectedDate) continue;
        const txAccId = tx.bankAccountId || defaultId;
        if (txAccId !== account.id) continue;

        const isPrior = Boolean(selectedDate && tx.date < selectedDate);
        if (isPrior) {
          if (tx.type === "Bank Deposit" || tx.type === "Cash to Bank Transfer") {
            priorDeposits += tx.amount;
          } else if (tx.type === "Bank Withdrawal") {
            priorWithdrawals += tx.amount;
          }
          continue;
        }

        if (tx.type === "Bank Deposit") {
          if (tx.category === "Ticket Payment") ticketDeposits += tx.amount;
          else otherDeposits += tx.amount;
        } else if (tx.type === "Cash to Bank Transfer") {
          cashToBankDeposits += tx.amount;
        } else if (tx.type === "Bank Withdrawal") {
          totalWithdrawals += tx.amount;
        }
      }

      // Today's opening balance = yesterday's closing balance (initial opening + all prior net movements)
      const carriedOpening = account.openingBalance + priorDeposits - priorWithdrawals;
      const totalDeposits = ticketDeposits + cashToBankDeposits + otherDeposits;
      const closingBalance = carriedOpening + totalDeposits - totalWithdrawals;

      return {
        account,
        openingBalance: carriedOpening,
        ticketDeposits,
        cashToBankDeposits,
        otherDeposits,
        totalDeposits,
        totalWithdrawals,
        closingBalance,
      };
    });
  }, [state.bankAccounts, state.transactions, selectedDate]);

  const defaultBankAccount = useMemo(
    () => state.bankAccounts.find((b) => b.isDefault) ?? state.bankAccounts[0] ?? null,
    [state.bankAccounts]
  );

  const bankSummary = useMemo<BankSummary>(() => {
    return bankAccountSummaries.reduce<BankSummary>(
      (acc, item) => ({
        openingBalance: acc.openingBalance + item.openingBalance,
        ticketBankDeposits: acc.ticketBankDeposits + item.ticketDeposits,
        cashToBankDeposits: acc.cashToBankDeposits + item.cashToBankDeposits,
        otherBankDeposits: acc.otherBankDeposits + item.otherDeposits,
        totalDeposits: acc.totalDeposits + item.totalDeposits,
        totalWithdrawals: acc.totalWithdrawals + item.totalWithdrawals,
        closingBalance: acc.closingBalance + item.closingBalance,
      }),
      {
        openingBalance: 0,
        ticketBankDeposits: 0,
        cashToBankDeposits: 0,
        otherBankDeposits: 0,
        totalDeposits: 0,
        totalWithdrawals: 0,
        closingBalance: 0,
      }
    );
  }, [bankAccountSummaries]);

  const getDailyCashSummary = useCallback(
    (date: string): DailyCashSummary => {
      const existingClosing = state.dailyClosings.find((c) => c.date === date);

      const priorClosings = state.dailyClosings
        .filter((c) => c.date < date)
        .sort((a, b) => b.date.localeCompare(a.date));

      const hasPriorCashTxn = state.transactions.some(
        (txn) =>
          txn.date < date &&
          (txn.type === "Cash In" ||
            txn.type === "Cash Out" ||
            txn.type === "Cash to Bank Transfer")
      );

      // Today's opening cash always carries forward yesterday's closing cash whenever prior history exists.
      // Only on the very first day (no prior closings or cash txns) use this day's saved openingCash seed.
      let openingCash = 0;
      if (priorClosings.length > 0 || hasPriorCashTxn) {
        let anchorDate = "";
        let includeAnchorDateTxns = false;

        const latestClosedPrior = priorClosings.find((c) => c.actualClosingCash !== null);
        if (latestClosedPrior && latestClosedPrior.actualClosingCash !== null) {
          openingCash = latestClosedPrior.actualClosingCash;
          anchorDate = latestClosedPrior.date;
          includeAnchorDateTxns = false; // Transactions on anchorDate are already inside actualClosingCash
        } else if (priorClosings.length > 0) {
          const earliestPrior = priorClosings[priorClosings.length - 1];
          openingCash = earliestPrior.openingCash;
          anchorDate = earliestPrior.date;
          includeAnchorDateTxns = true; // Anchor day wasn't closed, so include its cash txns too
        }

        for (const txn of state.transactions) {
          if (txn.date >= date) continue;
          if (anchorDate) {
            if (includeAnchorDateTxns ? txn.date < anchorDate : txn.date <= anchorDate) {
              continue;
            }
          }
          if (txn.type === "Cash In") {
            openingCash += txn.amount;
          } else if (txn.type === "Cash Out" || txn.type === "Cash to Bank Transfer") {
            openingCash -= txn.amount;
          }
        }
      } else {
        openingCash = existingClosing?.openingCash ?? 0;
      }

      let ticketCashIn = 0;
      let otherCashIn = 0;
      let expenseCashOut = 0;
      let cashToBankTransfer = 0;

      for (const txn of state.transactions) {
        if (txn.date !== date) continue;
        if (txn.type === "Cash In") {
          if (txn.category === "Ticket Payment") ticketCashIn += txn.amount;
          else otherCashIn += txn.amount;
        } else if (txn.type === "Cash Out") {
          expenseCashOut += txn.amount;
        } else if (txn.type === "Cash to Bank Transfer") {
          cashToBankTransfer += txn.amount;
        }
      }

      const totalCashIn = ticketCashIn + otherCashIn;
      const totalCashOut = expenseCashOut + cashToBankTransfer;
      const expectedClosingCash = openingCash + totalCashIn - totalCashOut;
      const actualClosingCash = existingClosing?.actualClosingCash ?? null;
      const variance =
        actualClosingCash !== null ? actualClosingCash - expectedClosingCash : null;

      return {
        date,
        openingCash,
        ticketCashIn,
        otherCashIn,
        totalCashIn,
        expenseCashOut,
        cashToBankTransfer,
        totalCashOut,
        expectedClosingCash,
        actualClosingCash,
        variance,
        remarks: existingClosing?.remarks ?? "",
        closedBy: existingClosing?.closedBy,
        closedAt: existingClosing?.closedAt,
        isClosed: actualClosingCash !== null,
        isLocked: Boolean(existingClosing?.isLocked),
      };
    },
    [state.dailyClosings, state.transactions]
  );

  const latestSystemBalance = useMemo(() => {
    if (state.systemBalances.length === 0) return null;
    return [...state.systemBalances].sort((a, b) => b.date.localeCompare(a.date))[0];
  }, [state.systemBalances]);

  const { pendingTicketsCount, totalPendingReceivables } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const t of state.tickets) {
      if (t.paymentStatus === "Refund" || t.paymentStatus === "Paid") continue;
      const due = Math.max(0, t.rate - t.paidAmount);
      if (due > 0) {
        count += 1;
        total += due;
      }
    }
    return { pendingTicketsCount: count, totalPendingReceivables: total };
  }, [state.tickets]);

  const addTicket = useCallback(
    async (input: AddTicketInput): Promise<Ticket | null> => {
      setIsSaving(true);
      const res = await apiRequest<{ ticket: Ticket }>("/api/tickets", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not save ticket", description: res.error });
        return null;
      }
      await refreshData();
      const saved = res.data.ticket;
      pushToast({
        type: "success",
        title:
          saved.paymentStatus === "Refund"
            ? `Refund Ticket #${saved.ticketNumber} saved`
            : `Ticket #${saved.ticketNumber} saved`,
        description:
          saved.paymentStatus === "Refund"
            ? `Refund of ${formatNPR(saved.refundAmount || saved.rate)} posted to ${
                saved.paymentMethod === "Cash"
                  ? "Cash Out Ledger"
                  : `${saved.bankAccountName || "Bank"} Withdrawal`
              }.`
            : saved.paidAmount > 0
            ? `${formatNPR(saved.paidAmount)} posted to ${
                saved.paymentMethod === "Cash"
                  ? "Cash Ledger"
                  : saved.bankAccountName || "Bank Ledger"
              }.`
            : `Saved as Pending (${formatNPR(saved.rate)} receivable).`,
      });
      return saved;
    },
    [pushToast, refreshData]
  );

  const addTicketsBulk = useCallback(
    async (
      tickets: AddTicketInput[],
      saveNewLocations = true
    ): Promise<number> => {
      setIsSaving(true);
      const res = await apiRequest<{ count: number; tickets: Ticket[] }>(
        "/api/tickets/bulk",
        {
          method: "POST",
          body: JSON.stringify({ tickets, saveNewLocations }),
        }
      );
      setIsSaving(false);
      if (!res.ok) {
        pushToast({
          type: "error",
          title: "Bulk import failed",
          description: res.error,
        });
        return 0;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `${res.data.count} ticket${res.data.count === 1 ? "" : "s"} imported`,
        description: "All Cash, Bank/eSewa, Payment, and Daily Cash ledgers updated.",
      });
      return res.data.count;
    },
    [pushToast, refreshData]
  );

  const updateTicket = useCallback(
    async (id: string, input: AddTicketInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest<{ ticket: Ticket }>(`/api/tickets/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `Ticket #${input.ticketNumber} updated`,
        description: "Ledger entries & balances recalculated.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteTicket = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/tickets/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "info",
        title: "Ticket deleted",
        description: "Associated auto-posted ledger vouchers reversed.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const recordTicketPayment = useCallback(
    async (ticketId: string, payment: RecordPaymentInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/tickets/${ticketId}/payments`, {
        method: "POST",
        body: JSON.stringify(payment),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Payment failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: "Payment recorded in ledger",
        description: `${formatNPR(payment.amount)} (${payment.paymentMethod}) posted.`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const refundTicket = useCallback(
    async (ticketId: string, refund: RefundTicketInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/tickets/${ticketId}/refund`, {
        method: "POST",
        body: JSON.stringify(refund),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Refund failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "warning",
        title: "Ticket Refund Processed",
        description: `${formatNPR(refund.amount)} (${refund.refundMethod}) posted as Customer Refund.`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const addTransaction = useCallback(
    async (input: AddTransactionInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/transactions", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Transaction failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `${input.type} posted`,
        description:
          input.type === "Cash to Bank Transfer"
            ? `${formatNPR(input.amount)} transferred from Cash to Bank without double-counting.`
            : `${formatNPR(input.amount)} saved to ledger.`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateTransaction = useCallback(
    async (id: string, input: AddTransactionInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/transactions/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: "Voucher updated",
        description: `${input.type} · ${formatNPR(input.amount)}`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteTransaction = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/transactions/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Cannot delete entry", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Ledger entry removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  const addBankAccount = useCallback(
    async (input: AddBankAccountInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/bank-accounts", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add account", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `${input.name} added`,
        description: `${input.accountType} account is now available across Tickets & Ledger.`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateBankAccount = useCallback(
    async (id: string, partial: Partial<AddBankAccountInput>): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/bank-accounts/${id}`, {
        method: "PUT",
        body: JSON.stringify(partial),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "Bank / Wallet account updated" });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteBankAccount = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/bank-accounts/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Cannot remove account", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Account removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  const addSystemBalance = useCallback(
    async (input: { date: string; amount: number; remarks: string }): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/system-balances", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Save failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: "Manual System Balance saved",
        description: `${formatNPR(input.amount)} recorded.`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const editSystemBalance = useCallback(
    async (
      id: string,
      input: { amount: number; remarks: string; editNote: string }
    ): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/system-balances/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Correction failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: "System balance corrected",
        description: "Adjustment saved in Edit History.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteSystemBalance = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest(`/api/system-balances/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "System balance entry deleted" });
      return true;
    },
    [pushToast, refreshData]
  );

  const saveDailyCashClosing = useCallback(
    async (input: {
      date: string;
      openingCash: number;
      actualClosingCash: number | null;
      remarks: string;
    }): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/daily-cash", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Save failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title:
          input.actualClosingCash !== null
            ? "Daily cash closing saved"
            : "Opening cash updated",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const toggleCashDayLock = useCallback(
    async (date: string, isLocked: boolean): Promise<boolean> => {
      setIsSaving(true);
      const res = await apiRequest("/api/daily-cash", {
        method: "PATCH",
        body: JSON.stringify({ date, isLocked }),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Lock update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "info",
        title: isLocked ? "Cash day locked" : "Cash day unlocked",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const exportBackupJSON = useCallback(async () => {
    const res = await apiRequest<Record<string, unknown>>("/api/backup", { method: "GET" });
    if (!res.ok) {
      pushToast({ type: "error", title: "Backup export failed", description: res.error });
      return;
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `best-midwest-backup-${selectedDate}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast({ type: "success", title: "MongoDB backup downloaded" });
  }, [selectedDate, pushToast]);

  const importBackupJSON = useCallback(
    async (jsonStr: string): Promise<boolean> => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonStr);
      } catch {
        pushToast({ type: "error", title: "Invalid JSON file" });
        return false;
      }
      setIsSaving(true);
      const res = await apiRequest("/api/backup", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Restore failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "Backup restored into MongoDB" });
      return true;
    },
    [pushToast, refreshData]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      user,
      isLoading,
      isSaving,
      selectedDate,
      setSelectedDate,
      calendarMode,
      toggleCalendarMode,
      formatDisplayDate,
      formatLocationCode,
      formatRoute,
      knownLocations,
      knownStaff,
      defaultBankAccount,
      bankAccountSummaries,
      bankSummary,
      getDailyCashSummary,
      latestSystemBalance,
      pendingTicketsCount,
      totalPendingReceivables,
      refreshData,
      logout,
      changePassword,
      updateCompanySettings,
      addStaff,
      updateStaff,
      deleteStaff,
      addLocation,
      updateLocation,
      deleteLocation,
      addTicket,
      addTicketsBulk,
      updateTicket,
      deleteTicket,
      recordTicketPayment,
      refundTicket,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addBankAccount,
      updateBankAccount,
      deleteBankAccount,
      addSystemBalance,
      editSystemBalance,
      deleteSystemBalance,
      saveDailyCashClosing,
      toggleCashDayLock,
      exportBackupJSON,
      importBackupJSON,
      toasts,
      pushToast,
      dismissToast,
      searchModalOpen,
      setSearchModalOpen,
      confirmDialog,
      confirmAction,
      resolveConfirm,
    }),
    [
      state,
      user,
      isLoading,
      isSaving,
      selectedDate,
      calendarMode,
      toggleCalendarMode,
      formatDisplayDate,
      formatLocationCode,
      formatRoute,
      knownLocations,
      knownStaff,
      defaultBankAccount,
      bankAccountSummaries,
      bankSummary,
      getDailyCashSummary,
      latestSystemBalance,
      pendingTicketsCount,
      totalPendingReceivables,
      refreshData,
      logout,
      changePassword,
      updateCompanySettings,
      addStaff,
      updateStaff,
      deleteStaff,
      addLocation,
      updateLocation,
      deleteLocation,
      addTicket,
      addTicketsBulk,
      updateTicket,
      deleteTicket,
      recordTicketPayment,
      refundTicket,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addBankAccount,
      updateBankAccount,
      deleteBankAccount,
      addSystemBalance,
      editSystemBalance,
      deleteSystemBalance,
      saveDailyCashClosing,
      toggleCashDayLock,
      exportBackupJSON,
      importBackupJSON,
      toasts,
      pushToast,
      dismissToast,
      searchModalOpen,
      setSearchModalOpen,
      confirmDialog,
      confirmAction,
      resolveConfirm,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used within StoreProvider");
  }
  return ctx;
}
