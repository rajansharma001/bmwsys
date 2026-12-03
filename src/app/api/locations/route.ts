import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { locationCreateSchema } from "@/lib/validators";
import { AuditLogModel, LocationModel, toLocationDTO } from "@/models";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const list = await LocationModel.find({ isActive: true }).sort({ name: 1 }).lean();
  return NextResponse.json({ locations: list.map(toLocationDTO) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = locationCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid location details." },
        { status: 400 }
      );
    }

    const name = parsed.data.name;
    const code = (parsed.data.code || "").trim().toUpperCase();
    const activeLocations = await LocationModel.find({ isActive: true }).lean();
    const duplicate = activeLocations.find(
      (loc) => loc.name.trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
      return NextResponse.json(
        { error: `Location "${name}" already exists in the destinations list.` },
        { status: 409 }
      );
    }

    const created = await LocationModel.create({
      name,
      code,
      isActive: true,
    });

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CREATE",
      module: "Locations",
      summary: `Added route location "${created.name}"${created.code ? ` (${created.code})` : ""}`,
    });

    return NextResponse.json(
      { location: toLocationDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/locations error:", err);
    return NextResponse.json(
      { error: "Failed to add location." },
      { status: 500 }
    );
  }
}
