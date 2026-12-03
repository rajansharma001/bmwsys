import { ensureSeeded } from "@/lib/seedDb";
import {
  AppSettingsModel,
  AuditLogModel,
  BankAccountModel,
  DailyCashClosingModel,
  LocationModel,
  StaffModel,
  SystemBalanceModel,
  TicketModel,
  toAuditLogDTO,
  toBankAccountDTO,
  toDailyCashDTO,
  toLocationDTO,
  toSettingsDTO,
  toStaffDTO,
  toSystemBalanceDTO,
  toTicketDTO,
  toTransactionDTO,
  TransactionModel,
} from "@/models";
import { StoreState } from "@/types";

export async function loadBootstrapState(): Promise<StoreState> {
  await ensureSeeded();

  const [
    tickets,
    transactions,
    bankAccounts,
    staff,
    locations,
    systemBalances,
    dailyClosings,
    auditLogs,
    settingsDoc,
  ] = await Promise.all([
    TicketModel.find({}).sort({ dateOfBooking: -1, createdAt: -1 }).lean(),
    TransactionModel.find({}).sort({ date: -1, createdAt: -1 }).lean(),
    BankAccountModel.find({ isActive: true })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean(),
    StaffModel.find({ isActive: true }).sort({ name: 1 }).lean(),
    LocationModel.find({ isActive: true }).sort({ name: 1 }).lean(),
    SystemBalanceModel.find({}).sort({ date: -1 }).lean(),
    DailyCashClosingModel.find({}).sort({ date: -1 }).lean(),
    AuditLogModel.find({}).sort({ timestamp: -1 }).limit(200).lean(),
    AppSettingsModel.findOne({ key: "default" }).lean(),
  ]);

  return {
    tickets: tickets.map(toTicketDTO),
    transactions: transactions.map(toTransactionDTO),
    bankAccounts: bankAccounts.map(toBankAccountDTO),
    staff: staff.map(toStaffDTO),
    locations: locations.map(toLocationDTO),
    systemBalances: systemBalances.map(toSystemBalanceDTO),
    dailyClosings: dailyClosings.map(toDailyCashDTO),
    auditLogs: auditLogs.map(toAuditLogDTO),
    settings: toSettingsDTO(settingsDoc),
  };
}
