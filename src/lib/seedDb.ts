import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import {
  AppSettingsModel,
  BankAccountModel,
  UserModel,
} from "@/models";

let initializedThisProcess = false;

/**
 * Ensures ONLY essential system records exist on a brand-new MongoDB database:
 * 1) Single Admin user account (from environment variables)
 * 2) Default AppSettings document
 * 3) Default primary bank account (Muktinath Bikas Bank Ltd. with Rs. 0 opening balance)
 *
 * ZERO static/fake demo tickets, transactions, system balances, or cash closings are created.
 */
export async function ensureSeeded(): Promise<void> {
  await connectDB();

  if (initializedThisProcess) {
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Ensure single Admin account exists (requires ADMIN_PASSWORD from environment on a brand-new DB)
  const adminEmail = (
    process.env.ADMIN_EMAIL || "admin@bestmidwest.com.np"
  ).toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME || "Admin";

  const userCount = await UserModel.countDocuments();
  if (userCount === 0) {
    if (!adminPassword || adminPassword.length < 8) {
      throw new Error(
        "ADMIN_PASSWORD environment variable (min 8 chars) is required to initialize the first Admin account."
      );
    }
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await UserModel.create({
      email: adminEmail,
      passwordHash,
      name: adminName,
      role: "Admin",
    });
  }

  // 2. Ensure AppSettings singleton exists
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

  // 3. Ensure Muktinath Bikas Bank exists if no bank/wallet accounts exist yet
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
