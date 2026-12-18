import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleSettingsDTO } from "@/lib/vehicle/models";
import { vehicleSettingsInputSchema } from "@/lib/vehicle/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleSettingsModel } = getVehicleModels(conn);
    const doc = await VehicleSettingsModel.findOne({ key: "default" }).lean();
    return NextResponse.json({ settings: toVehicleSettingsDTO(doc) });
  } catch (err) {
    console.error("GET /api/vehicle/settings error:", err);
    return NextResponse.json({ error: "Failed to load settings." }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleSettingsModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const body = await request.json().catch(() => null);
    const parsed = vehicleSettingsInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings." },
        { status: 400 }
      );
    }

    const updated = await VehicleSettingsModel.findOneAndUpdate(
      { key: "default" },
      { $set: parsed.data },
      { upsert: true, returnDocument: "after" }
    ).lean();

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "SETTINGS",
      module: "Settings",
      summary: `Updated VMS company settings (${parsed.data.companyName})`,
    });

    return NextResponse.json({ settings: toVehicleSettingsDTO(updated) });
  } catch (err) {
    console.error("PUT /api/vehicle/settings error:", err);
    return NextResponse.json({ error: "Failed to save settings." }, { status: 500 });
  }
}
