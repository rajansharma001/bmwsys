import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { loadVehicleBootstrapState } from "@/lib/vehicle/bootstrap";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const state = await loadVehicleBootstrapState();
    return NextResponse.json({
      user: auth.user,
      state,
    });
  } catch (err) {
    console.error("GET /api/vehicle/bootstrap error:", err);
    return NextResponse.json(
      { error: "Failed to load Vehicle Management System data." },
      { status: 500 }
    );
  }
}
