import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toTripDTO } from "@/lib/vehicle/models";
import { formatNPR } from "@/lib/format";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; paymentId: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id, paymentId } = await context.params;
  if (
    !mongoose.Types.ObjectId.isValid(id) ||
    !mongoose.Types.ObjectId.isValid(paymentId)
  ) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  try {
    const conn = await connectVehicleDB();
    const { TripModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const trip = await TripModel.findById(id);
    if (!trip) {
      return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    }

    const removed = trip.payments.find((p) => p._id.toString() === paymentId);
    if (!removed) {
      return NextResponse.json({ error: "Payment entry not found." }, { status: 404 });
    }

    trip.payments = trip.payments.filter((p) => p._id.toString() !== paymentId);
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
      action: "DELETE",
      module: "Trips",
      summary: `Removed payment of ${formatNPR(removed.amount)} from ${trip.tripCode}`,
    });

    return NextResponse.json({ trip: toTripDTO(trip.toObject()) });
  } catch (err) {
    console.error("DELETE /api/vehicle/trips/[id]/payments/[paymentId] error:", err);
    return NextResponse.json({ error: "Failed to remove payment." }, { status: 500 });
  }
}
