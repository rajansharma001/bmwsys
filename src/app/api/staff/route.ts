import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { staffCreateSchema } from "@/lib/validators";
import { AuditLogModel, StaffModel, toStaffDTO } from "@/models";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  await connectDB();
  const list = await StaffModel.find({ isActive: true }).sort({ name: 1 }).lean();
  return NextResponse.json({ staff: list.map(toStaffDTO) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    const parsed = staffCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff details." },
        { status: 400 }
      );
    }

    const name = parsed.data.name;
    const activeStaff = await StaffModel.find({ isActive: true }).lean();
    const duplicate = activeStaff.find(
      (s) => s.name.trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
      return NextResponse.json(
        { error: `Staff member "${name}" already exists in the directory.` },
        { status: 409 }
      );
    }

    const created = await StaffModel.create({
      name,
      designation: parsed.data.designation || "Booking Staff",
      phone: parsed.data.phone || "",
      isActive: true,
    });

    await AuditLogModel.create({
      user: auth.user.name,
      role: auth.user.role,
      action: "CREATE",
      module: "Staff",
      summary: `Added staff member "${created.name}" (${created.designation})`,
    });

    return NextResponse.json(
      { staff: toStaffDTO(created.toObject()) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/staff error:", err);
    return NextResponse.json(
      { error: "Failed to add staff member." },
      { status: 500 }
    );
  }
}
