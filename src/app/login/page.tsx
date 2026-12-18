import React from "react";
import LoginClient from "./LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; email?: string; next?: string }>;
}) {
  const params = await searchParams;
  const initialError =
    typeof params.error === "string" && params.error.trim().length > 0
      ? params.error.trim()
      : null;
  const initialEmail =
    typeof params.email === "string" && params.email.trim().length > 0
      ? params.email.trim()
      : "";
  const rawNext = typeof params.next === "string" ? params.next : "/select";
  const nextPath =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && rawNext !== "/login"
      ? rawNext
      : "/select";

  return (
    <LoginClient
      initialEmail={initialEmail}
      initialError={initialError}
      nextPath={nextPath}
    />
  );
}
