import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleDTO } from "@/lib/vehicle/models";
import { vehicleInputSchema } from "@/lib/vehicle/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleModel } = getVehicleModels(conn);
    const list = await VehicleModel.find({}).sort({ plateNumber: 1 }).lean();
    return NextResponse.json({ vehicles: list.map(toVehicleDTO) });
  } catch (err) {
    console.error("GET /api/vehicle/vehicles error:", err);
    return NextResponse.json({ error: "Failed to load vehicles." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const body = await request.json().catch(() => null);
    const parsed = vehicleInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid vehicle data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const plate = input.plateNumber.trim().toUpperCase();
    const dup = await VehicleModel.findOne({ plateNumber: plate }).lean();
    if (dup) {
      return NextResponse.json(
        { error: `Vehicle plate "${plate}" already exists.` },
        { status: 409 }
      );
    }

    const created = await VehicleModel.create({
      ...input,
      plateNumber: plate,
    });

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "CREATE",
      module: "Vehicles",
      summary: `Registered vehicle ${created.plateNumber} (${created.modelType})`,
    });

    return NextResponse.json(
      { vehicle: toVehicleDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: number }).code === 11000
    ) {
      return NextResponse.json(
        { error: "Duplicate vehicle plate number." },
        { status: 409 }
      );
    }
    console.error("POST /api/vehicle/vehicles error:", err);
    return NextResponse.json({ error: "Failed to create vehicle." }, { status: 500 });
  }
}
