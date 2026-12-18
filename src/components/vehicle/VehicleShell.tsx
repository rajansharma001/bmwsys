"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  Car,
  CheckCircle2,
  ChevronDown,
  Download,
  Info,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  Route,
  Search,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useVehicleStore } from "@/context/VehicleContext";
import TripFormModal from "@/components/vehicle/TripFormModal";
import ExpenseFormModal from "@/components/vehicle/ExpenseFormModal";
import { formatNPR } from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";

const VMS_NAV = [
  { href: "/vehicle", label: "Dashboard", icon: LayoutDashboard, section: "Main" },
  {
    href: "/vehicle/trips",
    label: "Trips",
    icon: Route,
    section: "Main",
    showDueBadge: true,
  },
  {
    href: "/vehicle/expenses",
    label: "Expenses",
    icon: Receipt,
    section: "Main",
  },
  {
    href: "/vehicle/vehicles",
    label: "Vehicles",
    icon: Car,
    section: "Fleet",
  },
  {
    href: "/vehicle/drivers",
    label: "Drivers",
    icon: Users,
    section: "Fleet",
  },
  {
    href: "/vehicle/reports",
    label: "Reports",
    icon: BarChart3,
    section: "Fleet",
  },
];

export default function VehicleShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    user,
    todayIso,
    isLoading,
    isSaving,
    calendarMode,
    toggleCalendarMode,
    formatDisplayDate,
    expiryAlerts,
    overdueTrips,
    pendingTripsCount,
    totalPendingReceivables,
    logout,
    changePassword,
    updateSettings,
    exportBackupJSON,
    quickTripModalOpen,
    openQuickTripModal,
    closeQuickTripModal,
    quickTripPrefill,
    quickExpenseModalOpen,
    closeQuickExpenseModal,
    quickExpensePrefill,
    toasts,
    dismissToast,
    confirmDialog,
    resolveConfirm,
  } = useVehicleStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen && !notifOpen) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [userMenuOpen, notifOpen]);

  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [coName, setCoName] = useState("");
  const [coTagline, setCoTagline] = useState("");
  const [coAddress, setCoAddress] = useState("");
  const [coPhone, setCoPhone] = useState("");
  const [coPan, setCoPan] = useState("");
  const [warnDays, setWarnDays] = useState("30");
  const [urgentDays, setUrgentDays] = useState("15");
  const [overdueDays, setOverdueDays] = useState("7");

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
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchModalOpen(true);
      } else if (e.key === "Escape") {
        setSearchModalOpen(false);
        setSearchQuery("");
        setUserMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    if (searchModalOpen) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
  }, [searchModalOpen]);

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

  const closeSearchModal = () => {
    setSearchModalOpen(false);
    setSearchQuery("");
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        trips: state.trips.slice(0, 4),
        vehicles: state.vehicles.slice(0, 4),
        expenses: state.expenses.slice(0, 3),
      };
    }
    return {
      trips: state.trips
        .filter((t) =>
          `${t.tripCode} ${t.payeeName} ${t.contactNumber} ${t.vehiclePlate} ${t.driverName} ${t.route}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 5),
      vehicles: state.vehicles
        .filter((v) => `${v.plateNumber} ${v.modelType} ${v.status}`.toLowerCase().includes(q))
        .slice(0, 4),
      expenses: state.expenses
        .filter((e) =>
          `${e.voucherNo} ${e.category} ${e.vehiclePlate} ${e.driverName} ${e.remarks}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 4),
    };
  }, [searchQuery, state.trips, state.vehicles, state.expenses]);

  const openSettings = () => {
    setCoName(state.settings.companyName);
    setCoTagline(state.settings.companyTagline);
    setCoAddress(state.settings.address);
    setCoPhone(state.settings.phone);
    setCoPan(state.settings.panNumber);
    setWarnDays(String(state.settings.expiryWarningDays || 30));
    setUrgentDays(String(state.settings.expiryUrgentDays || 15));
    setOverdueDays(String(state.settings.overdueTripDays || 7));
    setUserMenuOpen(false);
    setSettingsOpen(true);
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateSettings({
      companyName: coName.trim() || state.settings.companyName,
      companyTagline: coTagline.trim(),
      address: coAddress.trim(),
      phone: coPhone.trim(),
      panNumber: coPan.trim(),
      expiryWarningDays: Math.max(7, Math.min(90, Number(warnDays) || 30)),
      expiryUrgentDays: Math.max(1, Math.min(45, Number(urgentDays) || 15)),
      overdueTripDays: Math.max(1, Math.min(60, Number(overdueDays) || 7)),
    });
    if (ok) setSettingsOpen(false);
  };

  const handlePwSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPw.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    const ok = await changePassword(curPw, newPw);
    if (ok) {
      setPwModalOpen(false);
      setCurPw("");
      setNewPw("");
      setConfirmPw("");
    }
  };

  const hasAlerts = expiryAlerts.length > 0 || overdueTrips.length > 0;
  const initials = (user?.name || "AD")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-layout vms-app">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div
        className={`sidebar-backdrop ${mobileOpen ? "open" : ""}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Sidebar — Exact Ticket System Shell */}
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Vehicle navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-logo">
            <Image
              src="/images/bmw-logo.jpg"
              alt="Best Mid West Tours & Travel Pvt. Ltd. logo"
              width={56}
              height={42}
              priority
              style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
            />
          </div>
          <div className="sidebar-brand-text" style={{ flex: 1 }}>
            <div className="sidebar-brand-title">Best Mid-West</div>
            <div className="sidebar-brand-sub">Vehicle</div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {["Main", "Fleet"].map((section) => {
            const items = VMS_NAV.filter((i) => i.section === section);
            return (
              <React.Fragment key={section}>
                <div className="sidebar-section-label">{section}</div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/vehicle"
                      ? pathname === "/vehicle"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`sidebar-link ${active ? "active" : ""}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon size={18} strokeWidth={active ? 2.2 : 1.9} />
                      <span>{item.label}</span>
                      {item.showDueBadge && pendingTripsCount > 0 && (
                        <span className="sidebar-badge" title="Trips with pending dues">
                          {pendingTripsCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <Link
            href="/select"
            className="workspace-switch-btn"
            title="Switch Workspace"
            onClick={() => setMobileOpen(false)}
          >
            <ArrowLeftRight size={14} />
            <span>Switch Workspace</span>
          </Link>
        </div>
      </aside>

      {/* Main Column — Exact Ticket System Topbar & Content */}
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen((v) => !v)}
            >
              <Menu size={20} />
            </button>

            <button
              type="button"
              id="vms-global-search-trigger"
              className="topbar-search-btn"
              onClick={() => setSearchModalOpen(true)}
            >
              <Search size={16} />
              <span className="topbar-search-text">Search trips, vehicles...</span>
              <span className="topbar-search-kbd">Ctrl + K</span>
            </button>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-primary btn-sm topbar-new-ticket-btn"
              onClick={() => openQuickTripModal()}
            >
              <Plus size={15} /> New Trip
            </button>

            <button
              type="button"
              id="vms-theme-toggle-btn"
              className="icon-btn"
              aria-pressed={darkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={darkMode ? "Light mode" : "Dark mode"}
              onClick={toggleDarkMode}
            >
              {darkMode ? <Sun size={16} color="#fbbf24" /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              id="vms-cal-mode-toggle-btn"
              className="icon-btn"
              aria-pressed={calendarMode === "BS"}
              title={
                calendarMode === "BS"
                  ? `Bikram Sambat (${formatBSDate(todayIso, true)}) — click for AD`
                  : `Gregorian AD — click for Nepali BS (${formatBSDate(todayIso, true)})`
              }
              style={{
                width: "auto",
                padding: "0 10px",
                fontWeight: 800,
                fontSize: 12,
                color: calendarMode === "BS" ? "var(--brand-primary)" : "var(--text-secondary)",
                borderColor: calendarMode === "BS" ? "var(--brand-primary)" : undefined,
                background: calendarMode === "BS" ? "var(--brand-primary-soft)" : undefined,
              }}
              onClick={toggleCalendarMode}
            >
              {calendarMode}
            </button>

            {/* Alerts Popover */}
            <div ref={notifRef} className="popover-wrap">
              <button
                type="button"
                id="vms-notifications-btn"
                className="icon-btn"
                aria-label="Fleet Alerts"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
              >
                <Bell size={18} />
                {hasAlerts && <span className="notif-dot" />}
              </button>

              {notifOpen && (
                <div className="popover-menu" style={{ width: 330 }}>
                  <div className="popover-header">
                    <span className="popover-title">Fleet &amp; Expiry Alerts</span>
                    <button
                      type="button"
                      className="btn-ghost btn-xs"
                      onClick={() => setNotifOpen(false)}
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="stack-14" style={{ padding: "6px 6px 8px", gap: 8, maxHeight: 340, overflowY: "auto" }}>
                    {overdueTrips.length > 0 && (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "var(--red-bg)", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/vehicle/trips?status=pending");
                        }}
                      >
                        <AlertTriangle size={16} color="var(--red-text)" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--red-text)" }}>
                            {overdueTrips.length} Overdue Unpaid Trip{overdueTrips.length > 1 ? "s" : ""}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            Total pending dues: {formatNPR(totalPendingReceivables)}
                          </div>
                        </div>
                      </button>
                    )}

                    {expiryAlerts.slice(0, 6).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="popover-item"
                        style={{
                          background:
                            a.severity === "expired"
                              ? "var(--red-bg)"
                              : a.severity === "urgent"
                              ? "var(--amber-bg)"
                              : "var(--blue-bg)",
                          alignItems: "flex-start",
                        }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push(
                            a.entityType === "Vehicle"
                              ? `/vehicle/vehicles/${a.entityId}`
                              : "/vehicle/drivers"
                          );
                        }}
                      >
                        <AlertTriangle
                          size={15}
                          color={
                            a.severity === "expired"
                              ? "var(--red-text)"
                              : a.severity === "urgent"
                              ? "var(--amber-text)"
                              : "var(--blue-text)"
                          }
                          style={{ marginTop: 2, flexShrink: 0 }}
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                            {a.documentType} · {a.entityLabel}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            {a.daysRemaining < 0
                              ? `Expired ${Math.abs(a.daysRemaining)}d ago`
                              : `Expires in ${a.daysRemaining}d`}{" "}
                            ({formatDisplayDate(a.expiryDate)})
                          </div>
                        </div>
                      </button>
                    ))}

                    {!hasAlerts && (
                      <div
                        style={{
                          padding: "8px 10px",
                          fontSize: 12.5,
                          color: "var(--green-text)",
                          display: "flex",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <CheckCircle2 size={16} />
                        All fleet documents valid and no overdue trips.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Admin Account Popover */}
            <div ref={userMenuRef} className="popover-wrap">
              <button
                type="button"
                id="vms-account-menu-btn"
                className="user-menu-btn"
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
              >
                <div className="user-avatar">{initials}</div>
                <div className="user-info">
                  <div className="user-name">{user?.name || "Admin"}</div>
                  <div className="user-role">{user?.email || "Authenticated"}</div>
                </div>
                <ChevronDown size={15} color="#7687a1" />
              </button>

              {userMenuOpen && (
                <div className="popover-menu" style={{ width: 255 }}>
                  <div className="popover-header">
                    <div>
                      <div className="popover-title">{user?.name || "Admin"}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {user?.email}
                      </div>
                    </div>
                    <span className="badge badge-green">Admin</span>
                  </div>
                  <button
                    type="button"
                    className="popover-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void exportBackupJSON();
                    }}
                  >
                    <Download size={15} color="#108550" />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>One-Click JSON Backup</span>
                  </button>
                  <button type="button" className="popover-item" onClick={openSettings}>
                    <Building2 size={15} color="#1a63e0" />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>VMS Settings &amp; Alerts</span>
                  </button>
                  <button
                    type="button"
                    className="popover-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setPwModalOpen(true);
                    }}
                  >
                    <KeyRound size={15} color="#1a63e0" />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Change Password</span>
                  </button>
                  <button
                    type="button"
                    className="popover-item"
                    style={{ color: "var(--red-text)" }}
                    onClick={() => {
                      setUserMenuOpen(false);
                      void logout();
                    }}
                  >
                    <LogOut size={15} />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="page-content" tabIndex={-1}>
          {isLoading ? (
            <div className="card" style={{ padding: "48px 24px", textAlign: "center" }}>
              <div style={{ fontWeight: 700, color: "var(--brand-navy)", fontSize: 15 }}>
                Loading Vehicle Fleet System...
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 4 }}>
                Syncing vehicles, drivers, trips, and P&amp;L records
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation — Exact Ticket Pattern */}
      <nav className="mobile-bottom-nav no-print" aria-label="Mobile quick navigation">
        {[
          { href: "/vehicle", label: "Home", icon: LayoutDashboard },
          { href: "/vehicle/trips", label: "Trips", icon: Route, badge: pendingTripsCount },
          { href: "/vehicle/expenses", label: "Expenses", icon: Receipt },
          { href: "/vehicle/vehicles", label: "Fleet", icon: Car },
          { href: "/vehicle/reports", label: "Reports", icon: BarChart3 },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/vehicle"
              ? pathname === "/vehicle"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`mobile-nav-item ${active ? "active" : ""}`}
            >
              <span className="mobile-nav-icon-wrap">
                <Icon size={19} />
                {item.badge ? <span className="mobile-nav-badge">{item.badge}</span> : null}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Global Search Modal (Ctrl+K) */}
      {searchModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Global VMS search"
          onClick={(e) => e.target === e.currentTarget && closeSearchModal()}
        >
          <div className="modal-card" style={{ maxWidth: 640 }}>
            <div className="modal-header" style={{ padding: "14px 18px" }}>
              <div className="search-input-wrap" style={{ flex: 1 }}>
                <Search size={16} className="search-input-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="input"
                  placeholder="Jump to trip code, payee, vehicle plate, driver, or expense..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeSearchModal}>
                Esc
              </button>
            </div>
            <div className="modal-body" style={{ padding: "14px 18px 20px" }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 8 }}>
                Matching Trips ({searchResults.trips.length})
              </div>
              {searchResults.trips.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  No matching trips found.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
                  {searchResults.trips.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="popover-item"
                      style={{ border: "1px solid var(--border-light)" }}
                      onClick={() => {
                        closeSearchModal();
                        router.push(`/vehicle/trips?q=${encodeURIComponent(t.tripCode)}`);
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)", fontSize: 12.5 }}>
                        {t.tripCode}
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{t.payeeName}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          <span className="mono" style={{ fontWeight: 600 }}>{t.vehiclePlate}</span> ·{" "}
                          {formatDisplayDate(t.fromDate)} ({t.days}d)
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="num" style={{ fontWeight: 700, fontSize: 13 }}>
                          {formatNPR(t.fare)}
                        </div>
                        <span
                          className={`badge ${
                            t.paymentStatus === "Paid"
                              ? "badge-paid"
                              : t.paymentStatus === "Partial"
                              ? "badge-partial"
                              : "badge-red"
                          }`}
                        >
                          {t.paymentStatus}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 8 }}>
                Matching Vehicles ({searchResults.vehicles.length})
              </div>
              {searchResults.vehicles.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  No matching vehicles found.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {searchResults.vehicles.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className="popover-item"
                      style={{ border: "1px solid var(--border-light)" }}
                      onClick={() => {
                        closeSearchModal();
                        router.push(`/vehicle/vehicles/${v.id}`);
                      }}
                    >
                      <Car size={15} color="var(--brand-primary)" />
                      <div style={{ flex: 1 }}>
                        <div className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{v.plateNumber}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {v.modelType}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          v.status === "Active"
                            ? "badge-paid"
                            : v.status === "In Maintenance"
                            ? "badge-pending"
                            : "badge-neutral"
                        }`}
                      >
                        {v.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Quick Modals */}
      <TripFormModal
        isOpen={quickTripModalOpen}
        onClose={closeQuickTripModal}
        prefillVehicleId={quickTripPrefill?.vehicleId}
        prefillDriverId={quickTripPrefill?.driverId}
      />

      <ExpenseFormModal
        isOpen={quickExpenseModalOpen}
        onClose={closeQuickExpenseModal}
        prefillVehicleId={quickExpensePrefill?.vehicleId}
        prefillDriverId={quickExpensePrefill?.driverId}
        prefillCategory={quickExpensePrefill?.category}
      />

      {/* VMS Settings Modal */}
      {settingsOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setSettingsOpen(false)}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge">
                  <Building2 size={17} />
                </div>
                <div>
                  <h2 className="card-title">VMS Settings &amp; Alert Windows</h2>
                  <p className="card-subtitle">Letterhead details &amp; automated expiry reminders</p>
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSettingsOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSettingsSubmit}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label">Company Name</label>
                  <input className="input" value={coName} onChange={(e) => setCoName(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Tagline / Subtitle</label>
                  <input className="input" value={coTagline} onChange={(e) => setCoTagline(e.target.value)} />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label">Phone</label>
                    <input className="input" value={coPhone} onChange={(e) => setCoPhone(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label">PAN / VAT No.</label>
                    <input className="input" value={coPan} onChange={(e) => setCoPan(e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <label className="field-label">Address (for PDF statements)</label>
                  <input className="input" value={coAddress} onChange={(e) => setCoAddress(e.target.value)} />
                </div>
                <div className="form-section">
                  <div className="form-section-title">Alert Thresholds</div>
                  <div className="form-grid-3">
                    <div className="field">
                      <label className="field-label">Expiry Warn (Days)</label>
                      <input type="number" min="7" max="90" className="input mono" value={warnDays} onChange={(e) => setWarnDays(e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="field-label">Urgent (Days)</label>
                      <input type="number" min="1" max="45" className="input mono" value={urgentDays} onChange={(e) => setUrgentDays(e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="field-label">Overdue Trip (Days)</label>
                      <input type="number" min="1" max="60" className="input mono" value={overdueDays} onChange={(e) => setOverdueDays(e.target.value)} />
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setSettingsOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {isSaving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Change Modal */}
      {pwModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setPwModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div className="card-title-group">
                <div className="card-icon-badge navy">
                  <KeyRound size={17} />
                </div>
                <div>
                  <h2 className="card-title">Change Admin Password</h2>
                  <p className="card-subtitle">Applies to both Ticket &amp; Vehicle systems</p>
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setPwModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handlePwSubmit}>
              <div className="modal-body stack-14">
                {pwError && <div className="callout callout-danger">{pwError}</div>}
                <div className="field">
                  <label className="field-label">Current Password</label>
                  <input type="password" className="input" value={curPw} onChange={(e) => setCurPw(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">New Password (min 8 chars)</label>
                  <input type="password" className="input" value={newPw} onChange={(e) => setNewPw(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Confirm New Password</label>
                  <input type="password" className="input" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setPwModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmDialog && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && resolveConfirm(false)}
        >
          <div className="modal-card" style={{ maxWidth: 430 }}>
            <div className="modal-header">
              <h2 className="card-title">{confirmDialog.title}</h2>
              <button type="button" className="icon-btn" onClick={() => resolveConfirm(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: 13.5, color: "var(--text-secondary)" }}>
              {confirmDialog.message}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => resolveConfirm(false)}>
                Cancel
              </button>
              <button
                type="button"
                className={`btn ${confirmDialog.danger ? "btn-danger" : "btn-primary"}`}
                onClick={() => resolveConfirm(true)}
              >
                {confirmDialog.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="toast-stack no-print" aria-live="assertive" role="status">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast-item ${toast.type}`}>
            <div style={{ marginTop: 1, flexShrink: 0 }}>
              {toast.type === "success" ? (
                <CheckCircle2 size={17} color="#16a34a" />
              ) : toast.type === "error" ? (
                <AlertTriangle size={17} color="#dc2626" />
              ) : toast.type === "warning" ? (
                <AlertTriangle size={17} color="#d97706" />
              ) : (
                <Info size={17} color="#2563eb" />
              )}
            </div>
            <div style={{ flex: 1 }}>
              <div className="toast-title">{toast.title}</div>
              {toast.description && <div className="toast-desc">{toast.description}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              style={{
                background: "transparent",
                border: "none",
                color: "#64748b",
                cursor: "pointer",
                padding: 2,
              }}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
