import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { bankAccountUpdateSchema } from "@/lib/validators";
import {
  AuditLogModel,
  BankAccountModel,
  TicketModel,
  toBankAccountDTO,
  TransactionModel,
} from "@/models";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = bankAccountUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account update." },
        { status: 400 }
      );
    }

    const account = await BankAccountModel.findById(id);
    if (!account) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (parsed.data.isDefault) {
      await BankAccountModel.updateMany({}, { $set: { isDefault: false } });
    }

    Object.assign(account, parsed.data);
    await account.save();

    // Keep denormalized bankAccountName in sync across both Transactions and Tickets
    if (parsed.data.name) {
      await Promise.all([
        TransactionModel.updateMany(
          { bankAccountId: account._id },
          { $set: { bankAccountName: account.name } }
        ),
        TicketModel.updateMany(
          { bankAccountId: account._id },
          { $set: { bankAccountName: account.name } }
        ),
      ]);
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "UPDATE",
      module: "Bank & Wallets",
      summary: `Updated account "${account.name}" (Opening: Rs. ${account.openingBalance})`,
    });

    return NextResponse.json({ bankAccount: toBankAccountDTO(account.toObject()) });
  } catch (err) {
    console.error("PUT /api/bank-accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update bank/wallet account." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid account ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const totalActive = await BankAccountModel.countDocuments({ isActive: true });
    if (totalActive <= 1) {
      return NextResponse.json(
        { error: "At least one Bank or Wallet account must remain active." },
        { status: 400 }
      );
    }

    const [linkedTxnCount, linkedTicketCount] = await Promise.all([
      TransactionModel.countDocuments({ bankAccountId: id }),
      TicketModel.countDocuments({ bankAccountId: id }),
    ]);
    if (linkedTxnCount > 0 || linkedTicketCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete account because ${linkedTxnCount} ledger transaction(s) and ${linkedTicketCount} ticket(s) reference it.`,
        },
        { status: 400 }
      );
    }

    const deleted = await BankAccountModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (deleted.isDefault) {
      const nextAccount = await BankAccountModel.findOne({ isActive: true });
      if (nextAccount) {
        nextAccount.isDefault = true;
        await nextAccount.save();
      }
    }

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "DELETE",
      module: "Bank & Wallets",
      summary: `Removed ${deleted.accountType} account "${deleted.name}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/bank-accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete bank/wallet account." },
      { status: 500 }
    );
  }
}
