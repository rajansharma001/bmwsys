import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectVehicleDB } from "@/lib/vehicle/db";
import { getVehicleModels, toVehicleAccountDTO } from "@/lib/vehicle/models";
import { vehicleAccountInputSchema } from "@/lib/vehicle/validators";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleAccountModel } = getVehicleModels(conn);
    const list = await VehicleAccountModel.find({ isActive: true })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();
    return NextResponse.json({ accounts: list.map(toVehicleAccountDTO) });
  } catch (err) {
    console.error("GET /api/vehicle/accounts error:", err);
    return NextResponse.json({ error: "Failed to load accounts." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const conn = await connectVehicleDB();
    const { VehicleAccountModel, VehicleAuditLogModel } = getVehicleModels(conn);
    const body = await request.json().catch(() => null);
    const parsed = vehicleAccountInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.isDefault) {
      await VehicleAccountModel.updateMany({}, { $set: { isDefault: false } });
    }

    const created = await VehicleAccountModel.create({
      ...input,
      isActive: true,
    });

    await VehicleAuditLogModel.create({
      user: auth.user.name,
      action: "CREATE",
      module: "Accounts",
      summary: `Added payment account ${created.name} (${created.methodType})`,
    });

    return NextResponse.json(
      { account: toVehicleAccountDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/vehicle/accounts error:", err);
    return NextResponse.json({ error: "Failed to create account." }, { status: 500 });
  }
}
