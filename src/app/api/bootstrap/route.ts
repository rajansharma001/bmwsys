import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { loadBootstrapState } from "@/lib/bootstrap";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const state = await loadBootstrapState();
    return NextResponse.json({
      user: auth.user,
      state,
    });
  } catch (err) {
    console.error("Bootstrap error:", err);
    return NextResponse.json(
      { error: "Failed to load data from MongoDB." },
      { status: 500 }
    );
  }
}
