import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { bankAccountCreateSchema } from "@/lib/validators";
import { AuditLogModel, BankAccountModel, toBankAccountDTO } from "@/models";
import { formatNPR } from "@/lib/format";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const list = await BankAccountModel.find({ isActive: true })
    .sort({ isDefault: -1, createdAt: 1 })
    .lean();
  return NextResponse.json({ bankAccounts: list.map(toBankAccountDTO) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = bankAccountCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid bank/wallet account details." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.isDefault) {
      await BankAccountModel.updateMany({}, { $set: { isDefault: false } });
    }

    const created = await BankAccountModel.create({
      name: input.name,
      accountType: input.accountType,
      accountNumber: input.accountNumber,
      branchOrProvider: input.branchOrProvider || "",
      openingBalance: input.openingBalance,
      openingDate: input.openingDate,
      isDefault: Boolean(input.isDefault),
      isActive: true,
    });

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CREATE",
      module: "Bank & Wallets",
      summary: `Added ${created.accountType} account "${created.name}" (${created.accountNumber}) with opening balance ${formatNPR(created.openingBalance)}`,
    });

    return NextResponse.json(
      { bankAccount: toBankAccountDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/bank-accounts error:", err);
    return NextResponse.json(
      { error: "Failed to add bank/wallet account." },
      { status: 500 }
    );
  }
}
