import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toDriverDTO } from "@/lib/vehicle/models";
import { driverInputSchema } from "@/lib/vehicle/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { DriverModel } = getVehicleModels(conn);
    const list = await DriverModel.find({}).sort({ fullName: 1 }).lean();
    return NextResponse.json({ drivers: list.map(toDriverDTO) });
  } catch (err) {
    console.error("GET /api/vehicle/drivers error:", err);
    return NextResponse.json({ error: "Failed to load drivers." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { DriverModel, VehicleModel, VehicleAuditLogModel } =
      getVehicleModels(conn);

    const body = await request.json().catch(() => null);
    const parsed = driverInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid driver data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let defaultVehicleId: mongoose.Types.ObjectId | null = null;
    let defaultVehiclePlate = "";

    if (
      input.defaultVehicleId &&
      mongoose.Types.ObjectId.isValid(input.defaultVehicleId)
    ) {
      const veh = await VehicleModel.findById(input.defaultVehicleId).lean();
      if (veh) {
        defaultVehicleId = veh._id;
        defaultVehiclePlate = veh.plateNumber;
      }
    }

    const created = await DriverModel.create({
      fullName: input.fullName,
      phone: input.phone,
      licenseNumber: input.licenseNumber,
      licenseExpiry: input.licenseExpiry,
      defaultVehicleId,
      defaultVehiclePlate,
      salaryRate: input.salaryRate,
      allowanceRate: input.allowanceRate,
      status: input.status,
      notes: input.notes,
    });

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "CREATE",
      module: "Drivers",
      summary: `Registered driver ${created.fullName}${defaultVehiclePlate ? ` (${defaultVehiclePlate})` : ""}`,
    });

    return NextResponse.json(
      { driver: toDriverDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/vehicle/drivers error:", err);
    return NextResponse.json({ error: "Failed to create driver." }, { status: 500 });
  }
}
