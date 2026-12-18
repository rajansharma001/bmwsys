import {
  DriverItem,
  ExpiryAlertItem,
  TripItem,
  VehicleExpenseItem,
  VehicleItem,
  VehiclePnLRow,
} from "@/types/vehicle";

/**
 * Inclusive day count between two YYYY-MM-DD dates (minimum 1 day).
 */
export function calculateTripDays(fromDate: string, toDate: string): number {
  if (!fromDate || !toDate) return 1;
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Returns true if [aFrom, aTo] overlaps [bFrom, bTo] (inclusive).
 */
export function datesOverlap(
  aFrom: string,
  aTo: string,
  bFrom: string,
  bTo: string
): boolean {
  if (!aFrom || !aTo || !bFrom || !bTo) return false;
  return aFrom <= bTo && bFrom <= aTo;
}

/**
 * Finds conflicting trips for the selected vehicle or driver within [fromDate, toDate].
 */
export function findScheduleOverlaps(
  trips: TripItem[],
  params: {
    fromDate: string;
    toDate: string;
    vehicleId?: string;
    driverId?: string;
    excludeTripId?: string;
  }
): { vehicleConflicts: TripItem[]; driverConflicts: TripItem[] } {
  const { fromDate, toDate, vehicleId, driverId, excludeTripId } = params;
  const vehicleConflicts: TripItem[] = [];
  const driverConflicts: TripItem[] = [];

  if (!fromDate || !toDate || toDate < fromDate) {
    return { vehicleConflicts, driverConflicts };
  }

  for (const trip of trips) {
    if (excludeTripId && trip.id === excludeTripId) continue;
    if (!datesOverlap(fromDate, toDate, trip.fromDate, trip.toDate)) continue;
    if (vehicleId && trip.vehicleId === vehicleId) {
      vehicleConflicts.push(trip);
    }
    if (driverId && trip.driverId && trip.driverId === driverId) {
      driverConflicts.push(trip);
    }
  }

  return { vehicleConflicts, driverConflicts };
}

/**
 * Days from `referenceIso` (usually today) until `targetIso`. Negative = already expired.
 */
export function daysUntilDate(targetIso: string, referenceIso: string): number | null {
  if (!targetIso || !/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) return null;
  const ref = new Date(`${referenceIso}T00:00:00Z`);
  const tgt = new Date(`${targetIso}T00:00:00Z`);
  if (Number.isNaN(ref.getTime()) || Number.isNaN(tgt.getTime())) return null;
  return Math.round((tgt.getTime() - ref.getTime()) / 86_400_000);
}

/**
 * Computes all document expiry alerts within `warningDays` (default 30), highlighting `urgentDays` (default 15) & expired.
 */
export function computeExpiryAlerts(
  _vehicles: VehicleItem[],
  drivers: DriverItem[],
  referenceIso: string,
  warningDays = 30,
  urgentDays = 15
): ExpiryAlertItem[] {
  const alerts: ExpiryAlertItem[] = [];

  const checkDoc = (
    entityType: "Vehicle" | "Driver",
    entityId: string,
    entityLabel: string,
    documentType: string,
    expiryDate: string
  ) => {
    const remaining = daysUntilDate(expiryDate, referenceIso);
    if (remaining === null || remaining > warningDays) return;
    const severity: ExpiryAlertItem["severity"] =
      remaining < 0 ? "expired" : remaining <= urgentDays ? "urgent" : "warning";
    alerts.push({
      id: `${entityType}_${entityId}_${documentType}`,
      entityType,
      entityId,
      entityLabel,
      documentType,
      expiryDate,
      daysRemaining: remaining,
      severity,
    });
  };

  for (const d of drivers) {
    if (d.status === "Inactive") continue;
    checkDoc("Driver", d.id, d.fullName, "Driving License", d.licenseExpiry);
  }

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * Returns trips with unpaid balance whose `toDate` is older than `overdueDays` (or past due).
 */
export function findOverdueUnpaidTrips(
  trips: TripItem[],
  referenceIso: string,
  overdueDays = 7
): Array<TripItem & { daysOverdue: number }> {
  const list: Array<TripItem & { daysOverdue: number }> = [];
  for (const t of trips) {
    if (t.balanceDue <= 0) continue;
    const diff = daysUntilDate(t.toDate, referenceIso);
    if (diff === null) continue;
    const daysPast = -diff;
    if (daysPast >= overdueDays) {
      list.push({ ...t, daysOverdue: daysPast });
    }
  }
  return list.sort((a, b) => b.daysOverdue - a.daysOverdue);
}

/**
 * Builds By-Vehicle P&L Matrix from already-filtered trips and expenses.
 */
export function buildVehiclePnLMatrix(
  vehicles: VehicleItem[],
  trips: TripItem[],
  expenses: VehicleExpenseItem[]
): VehiclePnLRow[] {
  const rows: VehiclePnLRow[] = vehicles.map((v) => {
    const vTrips = trips.filter((t) => t.vehicleId === v.id);
    const vExps = expenses.filter((e) => e.vehicleId === v.id);

    const revenue = vTrips.reduce((s, t) => s + t.fare, 0);
    const collected = vTrips.reduce((s, t) => s + t.paidAmount, 0);
    const pending = vTrips.reduce((s, t) => s + t.balanceDue, 0);
    const totalDays = vTrips.reduce((s, t) => s + t.days, 0);

    let oilFuel = 0;
    let maintenance = 0;
    let salary = 0;
    let advance = 0;
    let other = 0;
    const mileages: number[] = [];

    for (const e of vExps) {
      if (e.category === "Oil/Fuel") oilFuel += e.amount;
      else if (e.category === "Maintenance") maintenance += e.amount;
      else if (e.category === "Salary") salary += e.amount;
      else if (e.category === "Advance") advance += e.amount;
      else other += e.amount;

      if (e.computedMileage !== null && e.computedMileage > 0) {
        mileages.push(e.computedMileage);
      }
    }

    const totalExpenses = oilFuel + maintenance + salary + advance + other;
    const avgMileage =
      mileages.length > 0
        ? Math.round((mileages.reduce((s, m) => s + m, 0) / mileages.length) * 100) / 100
        : null;

    return {
      vehicleId: v.id,
      plateNumber: v.plateNumber,
      modelType: v.modelType,
      status: v.status,
      tripCount: vTrips.length,
      totalDays,
      revenue,
      collected,
      pending,
      oilFuel,
      maintenance,
      salary,
      advance,
      other,
      totalExpenses,
      netProfit: revenue - totalExpenses,
      avgMileage,
    };
  });

  // Include general/unassigned overhead row if any expenses have no vehicleId
  const generalExps = expenses.filter((e) => !e.vehicleId);
  if (generalExps.length > 0) {
    let oilFuel = 0;
    let maintenance = 0;
    let salary = 0;
    let advance = 0;
    let other = 0;
    for (const e of generalExps) {
      if (e.category === "Oil/Fuel") oilFuel += e.amount;
      else if (e.category === "Maintenance") maintenance += e.amount;
      else if (e.category === "Salary") salary += e.amount;
      else if (e.category === "Advance") advance += e.amount;
      else other += e.amount;
    }
    const totalExpenses = oilFuel + maintenance + salary + advance + other;
    rows.push({
      vehicleId: "__overhead__",
      plateNumber: "GENERAL",
      modelType: "Office / Unassigned Overhead",
      status: "Active",
      tripCount: 0,
      totalDays: 0,
      revenue: 0,
      collected: 0,
      pending: 0,
      oilFuel,
      maintenance,
      salary,
      advance,
      other,
      totalExpenses,
      netProfit: -totalExpenses,
      avgMileage: null,
    });
  }

  return rows;
}
