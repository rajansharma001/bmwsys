import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./vehicle.css";
import { getSessionUser } from "@/lib/auth";
import { loadVehicleBootstrapState } from "@/lib/vehicle/bootstrap";
import { VehicleProvider } from "@/context/VehicleContext";
import VehicleShell from "@/components/vehicle/VehicleShell";
import { VehicleStoreState } from "@/types/vehicle";

export const dynamic = "force-dynamic";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Vehicle Management System (VMS) — Fleet Operations & P&L",
  description:
    "Fleet trips, flexible payment collection, vehicle & driver registry, fuel mileage, expenses, salaries, and Profit & Loss reporting.",
};

export default async function VehicleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let initialUser = null;
  let initialState: VehicleStoreState | null = null;

  try {
    initialUser = await getSessionUser();
    if (initialUser) {
      initialState = await loadVehicleBootstrapState();
    }
  } catch (err) {
    console.error("SSR VehicleLayout bootstrap error:", err);
  }

  const initialDate = new Date().toISOString().slice(0, 10);

  return (
    <div className={inter.variable}>
      <VehicleProvider
        initialUser={initialUser}
        initialState={initialState}
        initialDate={initialDate}
      >
        <VehicleShell>{children}</VehicleShell>
      </VehicleProvider>
    </div>
  );
}
