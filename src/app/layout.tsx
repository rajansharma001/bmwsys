import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import AppShell from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import { loadBootstrapState } from "@/lib/bootstrap";
import { StoreState } from "@/types";

export const dynamic = "force-dynamic";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Best Mid-West Tours & Travels — Ticket Sales, Bank & Cash Ledger",
  description:
    "Full-stack MongoDB Ticket Sales, Payment Management, Bank/eSewa Ledger, Manual System Balance, and Daily Cash Reconciliation System.",
  icons: {
    icon: [{ url: "/images/bmw-logo.jpg", type: "image/jpeg" }],
    shortcut: "/images/bmw-logo.jpg",
    apple: "/images/bmw-logo.jpg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0d1d38",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let initialUser = null;
  let initialState: StoreState | null = null;

  try {
    initialUser = await getSessionUser();
    if (initialUser) {
      initialState = await loadBootstrapState();
    }
  } catch (err) {
    console.error("SSR layout bootstrap error:", err);
  }

  const initialDate = new Date().toISOString().slice(0, 10);

  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body>
        <StoreProvider
          initialUser={initialUser}
          initialState={initialState}
          initialDate={initialDate}
        >
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
