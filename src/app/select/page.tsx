import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "./select.css";
import { getSessionUser } from "@/lib/auth";
import SelectClient from "./SelectClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Select Workspace — Best Mid-West Tours & Travels",
  description: "Choose between Ticket Management System and Vehicle Management System.",
};

export default async function SelectWorkspacePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  return <SelectClient user={user} />;
}
