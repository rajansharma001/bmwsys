"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Car, LogOut, Moon, Sun, Ticket } from "lucide-react";
import { AuthUser } from "@/types";

export default function SelectClient({ user }: { user: AuthUser }) {
  const router = useRouter();
  const [darkMode, setDarkMode] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("bmwt_theme") === "dark";
      if (saved) {
        document.documentElement.classList.add("dark");
        const id = setTimeout(() => setDarkMode(true), 0);
        return () => clearTimeout(id);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "1") router.push("/");
      else if (e.key === "2") router.push("/vehicle");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        window.localStorage.setItem("bmwt_theme", next ? "dark" : "light");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      router.replace("/login");
    }
  };

  return (
    <div className="ws-shell">
      <header className="ws-topbar">
        <div className="ws-brand">
          <div className="ws-brand-logo">
            <Image
              src="/images/bmw-logo.jpg"
              alt="Best Mid-West logo"
              width={48}
              height={36}
              priority
              style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
            />
          </div>
          <div className="ws-brand-name">Best Mid-West</div>
        </div>

        <div className="ws-topbar-right">
          <button
            type="button"
            className="icon-btn"
            aria-label={darkMode ? "Light mode" : "Dark mode"}
            onClick={toggleDarkMode}
          >
            {darkMode ? <Sun size={16} color="#fbbf24" /> : <Moon size={16} />}
          </button>

          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}>
            {user.name}
          </span>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={signingOut}
            onClick={() => void handleLogout()}
          >
            <LogOut size={14} /> {signingOut ? "..." : "Sign Out"}
          </button>
        </div>
      </header>

      <main className="ws-main">
        <div className="ws-container">
          <h1 className="ws-title">Select Workspace</h1>

          <div className="ws-grid">
            <Link href="/" className="ws-card ticket">
              <div className="ws-card-icon ticket">
                <Ticket size={30} />
              </div>
              <div className="ws-card-title">Ticket</div>
              <div className="ws-card-cta">
                <span>Open</span>
                <span className="ws-card-arrow">
                  <ArrowRight size={16} />
                </span>
              </div>
            </Link>

            <Link href="/vehicle" className="ws-card vehicle">
              <div className="ws-card-icon vehicle">
                <Car size={30} />
              </div>
              <div className="ws-card-title">Vehicle</div>
              <div className="ws-card-cta">
                <span>Open</span>
                <span className="ws-card-arrow">
                  <ArrowRight size={16} />
                </span>
              </div>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
