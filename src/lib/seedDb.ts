import { connectDB } from "@/lib/db";
import { AppSettingsModel, BankAccountModel } from "@/models";

let initializedThisProcess = false;

/**
 * Ensures ONLY non-sensitive system defaults exist on a brand-new MongoDB database:
 * 1) Default AppSettings document
 * 2) Default primary bank account (Muktinath Bikas Bank Ltd. with Rs. 0 opening balance)
 *
 * Admin accounts and password hashes live exclusively in MongoDB (`users` collection) —
 * never in environment variables or frontend code.
 */
export async function ensureSeeded(): Promise<void> {
  await connectDB();

  if (initializedThisProcess) {
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Ensure AppSettings singleton exists
  await AppSettingsModel.findOneAndUpdate(
    { key: "default" },
    {
      $setOnInsert: {
        key: "default",
        companyName: "Best Mid-West Tours & Travels Pvt. Ltd",
        companyTagline: "Ticket Sales, Payment & Daily Cash Ledger System",
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  // 2. Ensure a default bank account exists if none exist yet
  const bankCount = await BankAccountModel.countDocuments();
  if (bankCount === 0) {
    await BankAccountModel.create({
      name: "Muktinath Bikas Bank Ltd.",
      accountType: "Bank",
      accountNumber: "0000000000",
      branchOrProvider: "Main Branch",
      openingBalance: 0,
      openingDate: todayIso,
      isDefault: true,
      isActive: true,
    });
  }

  initializedThisProcess = true;
}
