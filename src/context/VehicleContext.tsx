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
import { useRouter } from "next/navigation";
import { AuthUser, ToastMessage } from "@/types";
import {
  DriverItem,
  DriverStatus,
  ExpiryAlertItem,
  TripItem,
  VehicleExpenseCategory,
  VehicleExpenseItem,
  VehicleItem,
  VehiclePaymentMethod,
  VehicleSettings,
  VehicleStatus,
  VehicleStoreState,
} from "@/types/vehicle";
import { createId, formatDDMMYYYY, formatNPR } from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";
import {
  computeExpiryAlerts,
  findOverdueUnpaidTrips,
} from "@/lib/vehicle/calculations";

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

const EMPTY_VMS_STATE: VehicleStoreState = {
  vehicles: [],
  drivers: [],
  trips: [],
  expenses: [],
  accounts: [],
  settings: {
    companyName: "Best Mid-West Tours & Travels Pvt. Ltd",
    companyTagline: "Fleet Operations & Vehicle Accounting System",
    address: "",
    phone: "",
    panNumber: "",
    expiryWarningDays: 30,
    expiryUrgentDays: 15,
    overdueTripDays: 7,
  },
  auditLogs: [],
};

export interface VehicleInput {
  plateNumber: string;
  modelType: string;
  seatingCapacity: number;
  status: VehicleStatus;
  currentOdometer: number;
  insuranceExpiry: string;
  taxBluebookExpiry: string;
  routePermitExpiry: string;
  fitnessExpiry: string;
  notes: string;
}

export interface DriverInput {
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: string;
  defaultVehicleId: string;
  salaryRate: number;
  allowanceRate: number;
  status: DriverStatus;
  notes: string;
}

export interface TripInput {
  fromDate: string;
  toDate: string;
  vehicleId: string;
  driverId: string;
  route: string;
  fare: number;
  payeeName: string;
  contactNumber: string;
  remarks: string;
  tripExpense?: number;
  tripExpenseNote?: string;
  initialPayment?: {
    amount: number;
    paidDate: string;
    paymentMethod: VehiclePaymentMethod;
    accountId: string;
    referenceNo: string;
    remarks: string;
  };
}

export interface TripPaymentInput {
  amount: number;
  paidDate: string;
  paymentMethod: VehiclePaymentMethod;
  accountId: string;
  referenceNo: string;
  remarks: string;
}

export interface ExpenseInput {
  date: string;
  category: VehicleExpenseCategory;
  vehicleId: string;
  driverId: string;
  amount: number;
  paymentMethod: VehiclePaymentMethod;
  accountId: string;
  odometer: number | null;
  fuelLiters: number | null;
  billPhoto: string;
  remarks: string;
}

export interface AccountInput {
  name: string;
  methodType: VehiclePaymentMethod;
  accountNumber: string;
  openingBalance: number;
  isDefault: boolean;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

export interface KnownPayee {
  name: string;
  contact: string;
  tripCount: number;
}

interface VehicleContextValue {
  state: VehicleStoreState;
  user: AuthUser | null;
  todayIso: string;
  selectedMonth: string; // YYYY-MM or "all"
  setSelectedMonth: (m: string) => void;
  isLoading: boolean;
  isSaving: boolean;
  calendarMode: "AD" | "BS";
  toggleCalendarMode: () => void;
  formatDisplayDate: (iso: string) => string;
  expiryAlerts: ExpiryAlertItem[];
  overdueTrips: Array<TripItem & { daysOverdue: number }>;
  pendingTripsCount: number;
  totalPendingReceivables: number;
  knownPayees: KnownPayee[];
  refreshData: () => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  // Vehicles
  addVehicle: (input: VehicleInput) => Promise<VehicleItem | null>;
  updateVehicle: (id: string, input: VehicleInput) => Promise<boolean>;
  deleteVehicle: (id: string) => Promise<boolean>;
  // Drivers
  addDriver: (input: DriverInput) => Promise<DriverItem | null>;
  updateDriver: (id: string, input: DriverInput) => Promise<boolean>;
  deleteDriver: (id: string) => Promise<boolean>;
  // Trips & Payments
  addTrip: (input: TripInput) => Promise<TripItem | null>;
  updateTrip: (id: string, input: TripInput) => Promise<boolean>;
  deleteTrip: (id: string) => Promise<boolean>;
  addTripPayment: (tripId: string, input: TripPaymentInput) => Promise<boolean>;
  deleteTripPayment: (tripId: string, paymentId: string) => Promise<boolean>;
  // Expenses
  addExpense: (input: ExpenseInput) => Promise<VehicleExpenseItem | null>;
  updateExpense: (id: string, input: ExpenseInput) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  // Accounts & Settings
  addAccount: (input: AccountInput) => Promise<boolean>;
  updateAccount: (id: string, input: AccountInput) => Promise<boolean>;
  deleteAccount: (id: string) => Promise<boolean>;
  updateSettings: (input: VehicleSettings) => Promise<boolean>;
  // Backup
  exportBackupJSON: () => Promise<void>;
  importBackupJSON: (jsonStr: string) => Promise<boolean>;
  // Quick Global Modals
  quickTripModalOpen: boolean;
  openQuickTripModal: (prefill?: { vehicleId?: string; driverId?: string }) => void;
  closeQuickTripModal: () => void;
  quickTripPrefill: { vehicleId?: string; driverId?: string } | null;
  quickExpenseModalOpen: boolean;
  openQuickExpenseModal: (prefill?: {
    vehicleId?: string;
    driverId?: string;
    category?: VehicleExpenseCategory;
  }) => void;
  closeQuickExpenseModal: () => void;
  quickExpensePrefill: {
    vehicleId?: string;
    driverId?: string;
    category?: VehicleExpenseCategory;
  } | null;
  // UI helpers
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  confirmAction: (opts: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
}

const VehicleContext = createContext<VehicleContextValue | null>(null);

async function vmsApi<T>(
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
      error: "Network error communicating with VMS backend.",
      status: 0,
    };
  }
}

export function VehicleProvider({
  children,
  initialUser = null,
  initialState = null,
  initialDate,
}: {
  children: React.ReactNode;
  initialUser?: AuthUser | null;
  initialState?: VehicleStoreState | null;
  initialDate?: string;
}) {
  const router = useRouter();
  const todayIso = initialDate || getTodayIso();

  const [state, setState] = useState<VehicleStoreState>(
    initialState ?? EMPTY_VMS_STATE
  );
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    todayIso.slice(0, 7)
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialState && Boolean(initialUser));
  const [isSaving, setIsSaving] = useState(false);
  const [calendarMode, setCalendarMode] = useState<"AD" | "BS">("AD");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);
  const confirmRef = useRef<((ok: boolean) => void) | null>(null);

  const [quickTripModalOpen, setQuickTripModalOpen] = useState(false);
  const [quickTripPrefill, setQuickTripPrefill] = useState<{
    vehicleId?: string;
    driverId?: string;
  } | null>(null);

  const [quickExpenseModalOpen, setQuickExpenseModalOpen] = useState(false);
  const [quickExpensePrefill, setQuickExpensePrefill] = useState<{
    vehicleId?: string;
    driverId?: string;
    category?: VehicleExpenseCategory;
  } | null>(null);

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
    (iso: string): string => {
      if (!iso) return "—";
      return calendarMode === "BS" ? formatBSDate(iso) : formatDDMMYYYY(iso);
    },
    [calendarMode]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = createId("vms_toast");
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const confirmAction = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      confirmRef.current = resolve;
      setConfirmDialog(opts);
    });
  }, []);

  const resolveConfirm = useCallback((ok: boolean) => {
    setConfirmDialog(null);
    if (confirmRef.current) {
      confirmRef.current(ok);
      confirmRef.current = null;
    }
  }, []);

  const refreshData = useCallback(async () => {
    const res = await vmsApi<{ user: AuthUser; state: VehicleStoreState }>(
      "/api/vehicle/bootstrap",
      { method: "GET", cache: "no-store" }
    );
    if (!res.ok) {
      if (res.status === 401) setUser(null);
      setIsLoading(false);
      return;
    }
    setUser(res.data.user);
    setState(res.data.state);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!initialState && initialUser) {
      const id = setTimeout(() => {
        void refreshData();
      }, 0);
      return () => clearTimeout(id);
    }
  }, [initialState, initialUser, refreshData]);

  const logout = useCallback(async () => {
    await vmsApi("/api/auth/logout", { method: "POST" });
    setUser(null);
    setState(EMPTY_VMS_STATE);
    router.replace("/login");
  }, [router]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi<{ ok: boolean }>("/api/auth/change-password", {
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
        description: "Your new login password is active immediately.",
      });
      return true;
    },
    [pushToast]
  );

  // Derived Alerts & Lists
  const expiryAlerts = useMemo(
    () =>
      computeExpiryAlerts(
        state.vehicles,
        state.drivers,
        todayIso,
        state.settings.expiryWarningDays || 30,
        state.settings.expiryUrgentDays || 15
      ),
    [state.vehicles, state.drivers, todayIso, state.settings]
  );

  const overdueTrips = useMemo(
    () =>
      findOverdueUnpaidTrips(
        state.trips,
        todayIso,
        state.settings.overdueTripDays || 7
      ),
    [state.trips, todayIso, state.settings.overdueTripDays]
  );

  const { pendingTripsCount, totalPendingReceivables } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const t of state.trips) {
      if (t.balanceDue > 0) {
        count += 1;
        total += t.balanceDue;
      }
    }
    return { pendingTripsCount: count, totalPendingReceivables: total };
  }, [state.trips]);

  const knownPayees = useMemo<KnownPayee[]>(() => {
    const map = new Map<string, KnownPayee>();
    for (const t of state.trips) {
      const name = t.payeeName.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          name,
          contact: t.contactNumber || "",
          tripCount: 1,
        });
      } else {
        existing.tripCount += 1;
        if (!existing.contact && t.contactNumber) {
          existing.contact = t.contactNumber;
        }
      }
    }
    return [...map.values()].sort((a, b) => b.tripCount - a.tripCount);
  }, [state.trips]);

  // Vehicles CRUD
  const addVehicle = useCallback(
    async (input: VehicleInput): Promise<VehicleItem | null> => {
      setIsSaving(true);
      const res = await vmsApi<{ vehicle: VehicleItem }>("/api/vehicle/vehicles", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add vehicle", description: res.error });
        return null;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `Vehicle ${res.data.vehicle.plateNumber} added`,
      });
      return res.data.vehicle;
    },
    [pushToast, refreshData]
  );

  const updateVehicle = useCallback(
    async (id: string, input: VehicleInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/vehicles/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Vehicle ${input.plateNumber.toUpperCase()} updated` });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteVehicle = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/vehicles/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete blocked", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Vehicle removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Drivers CRUD
  const addDriver = useCallback(
    async (input: DriverInput): Promise<DriverItem | null> => {
      setIsSaving(true);
      const res = await vmsApi<{ driver: DriverItem }>("/api/vehicle/drivers", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add driver", description: res.error });
        return null;
      }
      await refreshData();
      pushToast({ type: "success", title: `Driver "${res.data.driver.fullName}" added` });
      return res.data.driver;
    },
    [pushToast, refreshData]
  );

  const updateDriver = useCallback(
    async (id: string, input: DriverInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/drivers/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Driver "${input.fullName}" updated` });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteDriver = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/drivers/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete blocked", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Driver removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Trips & Payments CRUD
  const addTrip = useCallback(
    async (input: TripInput): Promise<TripItem | null> => {
      setIsSaving(true);
      const res = await vmsApi<{ trip: TripItem }>("/api/vehicle/trips", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not save trip", description: res.error });
        return null;
      }
      await refreshData();
      const t = res.data.trip;
      pushToast({
        type: "success",
        title: `Trip ${t.tripCode} saved`,
        description: `${t.vehiclePlate} · ${t.days} day(s) · Fare ${formatNPR(t.fare)} (${t.paymentStatus})`,
      });
      return t;
    },
    [pushToast, refreshData]
  );

  const updateTrip = useCallback(
    async (id: string, input: TripInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/trips/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Trip update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "Trip updated" });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteTrip = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/trips/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Trip deleted" });
      return true;
    },
    [pushToast, refreshData]
  );

  const addTripPayment = useCallback(
    async (tripId: string, input: TripPaymentInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi<{ trip: TripItem }>(`/api/vehicle/trips/${tripId}/payments`, {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Payment failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: `Payment of ${formatNPR(input.amount)} recorded`,
        description: `Status is now ${res.data.trip.paymentStatus} · Due ${formatNPR(res.data.trip.balanceDue)}`,
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteTripPayment = useCallback(
    async (tripId: string, paymentId: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/trips/${tripId}/payments/${paymentId}`, {
        method: "DELETE",
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not remove payment", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Payment entry removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Expenses CRUD
  const addExpense = useCallback(
    async (input: ExpenseInput): Promise<VehicleExpenseItem | null> => {
      setIsSaving(true);
      const res = await vmsApi<{ expense: VehicleExpenseItem }>("/api/vehicle/expenses", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not log expense", description: res.error });
        return null;
      }
      await refreshData();
      const exp = res.data.expense;
      pushToast({
        type: exp.mileageAlert ? "warning" : "success",
        title: `${exp.category} (${exp.voucherNo}) logged`,
        description: exp.mileageAlert
          ? `${formatNPR(exp.amount)} · Fuel mileage dropped to ${exp.computedMileage} km/L!`
          : exp.computedMileage
          ? `${formatNPR(exp.amount)} · Mileage: ${exp.computedMileage} km/L`
          : `${formatNPR(exp.amount)}${exp.vehiclePlate ? ` · ${exp.vehiclePlate}` : ""}`,
      });
      return exp;
    },
    [pushToast, refreshData]
  );

  const updateExpense = useCallback(
    async (id: string, input: ExpenseInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/expenses/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "Expense updated" });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteExpense = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/expenses/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Expense deleted" });
      return true;
    },
    [pushToast, refreshData]
  );

  // Accounts & Settings
  const addAccount = useCallback(
    async (input: AccountInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi("/api/vehicle/accounts", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Could not add account", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Payment account "${input.name}" added` });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateAccount = useCallback(
    async (id: string, input: AccountInput): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/accounts/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Update failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: `Account "${input.name}" updated` });
      return true;
    },
    [pushToast, refreshData]
  );

  const deleteAccount = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi(`/api/vehicle/accounts/${id}`, { method: "DELETE" });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Delete failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "info", title: "Payment account removed" });
      return true;
    },
    [pushToast, refreshData]
  );

  const updateSettings = useCallback(
    async (input: VehicleSettings): Promise<boolean> => {
      setIsSaving(true);
      const res = await vmsApi("/api/vehicle/settings", {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Settings save failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({ type: "success", title: "VMS settings saved" });
      return true;
    },
    [pushToast, refreshData]
  );

  const exportBackupJSON = useCallback(async () => {
    const res = await vmsApi<Record<string, unknown>>("/api/vehicle/backup", {
      method: "GET",
    });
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
    a.download = `VMS_Backup_${todayIso}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast({ type: "success", title: "VMS JSON backup downloaded" });
  }, [pushToast, todayIso]);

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
      const res = await vmsApi("/api/vehicle/backup", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      setIsSaving(false);
      if (!res.ok) {
        pushToast({ type: "error", title: "Restore failed", description: res.error });
        return false;
      }
      await refreshData();
      pushToast({
        type: "success",
        title: "VMS backup restored",
        description: "All vehicles, drivers, trips, and expenses reloaded.",
      });
      return true;
    },
    [pushToast, refreshData]
  );

  const openQuickTripModal = useCallback(
    (prefill?: { vehicleId?: string; driverId?: string }) => {
      setQuickTripPrefill(prefill ?? null);
      setQuickTripModalOpen(true);
    },
    []
  );

  const closeQuickTripModal = useCallback(() => {
    setQuickTripModalOpen(false);
    setQuickTripPrefill(null);
  }, []);

  const openQuickExpenseModal = useCallback(
    (prefill?: {
      vehicleId?: string;
      driverId?: string;
      category?: VehicleExpenseCategory;
    }) => {
      setQuickExpensePrefill(prefill ?? null);
      setQuickExpenseModalOpen(true);
    },
    []
  );

  const closeQuickExpenseModal = useCallback(() => {
    setQuickExpenseModalOpen(false);
    setQuickExpensePrefill(null);
  }, []);

  const value = useMemo<VehicleContextValue>(
    () => ({
      state,
      user,
      todayIso,
      selectedMonth,
      setSelectedMonth,
      isLoading,
      isSaving,
      calendarMode,
      toggleCalendarMode,
      formatDisplayDate,
      expiryAlerts,
      overdueTrips,
      pendingTripsCount,
      totalPendingReceivables,
      knownPayees,
      refreshData,
      logout,
      changePassword,
      addVehicle,
      updateVehicle,
      deleteVehicle,
      addDriver,
      updateDriver,
      deleteDriver,
      addTrip,
      updateTrip,
      deleteTrip,
      addTripPayment,
      deleteTripPayment,
      addExpense,
      updateExpense,
      deleteExpense,
      addAccount,
      updateAccount,
      deleteAccount,
      updateSettings,
      exportBackupJSON,
      importBackupJSON,
      quickTripModalOpen,
      openQuickTripModal,
      closeQuickTripModal,
      quickTripPrefill,
      quickExpenseModalOpen,
      openQuickExpenseModal,
      closeQuickExpenseModal,
      quickExpensePrefill,
      toasts,
      pushToast,
      dismissToast,
      confirmDialog,
      confirmAction,
      resolveConfirm,
    }),
    [
      state,
      user,
      todayIso,
      selectedMonth,
      isLoading,
      isSaving,
      calendarMode,
      toggleCalendarMode,
      formatDisplayDate,
      expiryAlerts,
      overdueTrips,
      pendingTripsCount,
      totalPendingReceivables,
      knownPayees,
      refreshData,
      logout,
      changePassword,
      addVehicle,
      updateVehicle,
      deleteVehicle,
      addDriver,
      updateDriver,
      deleteDriver,
      addTrip,
      updateTrip,
      deleteTrip,
      addTripPayment,
      deleteTripPayment,
      addExpense,
      updateExpense,
      deleteExpense,
      addAccount,
      updateAccount,
      deleteAccount,
      updateSettings,
      exportBackupJSON,
      importBackupJSON,
      quickTripModalOpen,
      openQuickTripModal,
      closeQuickTripModal,
      quickTripPrefill,
      quickExpenseModalOpen,
      openQuickExpenseModal,
      closeQuickExpenseModal,
      quickExpensePrefill,
      toasts,
      pushToast,
      dismissToast,
      confirmDialog,
      confirmAction,
      resolveConfirm,
    ]
  );

  return (
    <VehicleContext.Provider value={value}>{children}</VehicleContext.Provider>
  );
}

export function useVehicleStore(): VehicleContextValue {
  const ctx = useContext(VehicleContext);
  if (!ctx) {
    throw new Error("useVehicleStore must be used inside VehicleProvider");
  }
  return ctx;
}
