import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toTripDTO } from "@/lib/vehicle/models";
import { tripPaymentInputSchema } from "@/lib/vehicle/validators";
import { formatNPR } from "@/lib/format";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid trip ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { TripModel, VehicleAccountModel, VehicleAuditLogModel } =
      getVehicleModels(conn);

    const trip = await TripModel.findById(id);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = tripPaymentInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const currentPaid = (trip.payments || []).reduce((s, p) => s + p.amount, 0);
    const remaining = Math.max(0, Math.round((trip.fare - currentPaid) * 100) / 100);
    if (remaining <= 0) {
      return NextResponse.json(
        { error: "This trip is already fully paid." },
        { status: 400 }
      );
    }

    const appliedAmount = Math.min(remaining, input.amount);
    let accountId: mongoose.Types.ObjectId | null = null;
    let accountName = "";

    if (input.accountId && mongoose.Types.ObjectId.isValid(input.accountId)) {
      const acc = await VehicleAccountModel.findById(input.accountId).lean();
      if (acc) {
        accountId = acc._id;
        accountName = acc.name;
      }
    }
    if (!accountId) {
      const fallback =
        (await VehicleAccountModel.findOne({ isDefault: true, isActive: true }).lean()) ||
        (await VehicleAccountModel.findOne({ isActive: true }).lean());
      if (fallback) {
        accountId = fallback._id;
        accountName = fallback.name;
      }
    }

    trip.payments.push({
      _id: new mongoose.Types.ObjectId(),
      amount: appliedAmount,
      paidDate: input.paidDate,
      paymentMethod: input.paymentMethod,
      accountId,
      accountName,
      referenceNo: input.referenceNo || "",
      remarks: input.remarks || "",
      createdAt: new Date(),
    });

    const newPaid =
      Math.round(trip.payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    const newDue = Math.max(0, Math.round((trip.fare - newPaid) * 100) / 100);
    trip.paidAmount = newPaid;
    trip.balanceDue = newDue;
    trip.paymentStatus =
      newPaid >= trip.fare && trip.fare > 0
        ? "Paid"
        : newPaid > 0
        ? "Partial"
        : "Unpaid";
    await trip.save();

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "PAYMENT",
      module: "Trips",
      summary: `Received ${formatNPR(appliedAmount)} (${input.paymentMethod}${accountName ? ` · ${accountName}` : ""}) for ${trip.tripCode} (${trip.payeeName})`,
    });

    return NextResponse.json({ trip: toTripDTO(trip.toObject()) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/vehicle/trips/[id]/payments error:", err);
    return NextResponse.json({ error: "Failed to record payment." }, { status: 500 });
  }
}
