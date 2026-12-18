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
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  Ticket,
  Vault,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatBankInitials, formatNPR } from "@/lib/format";
import { formatBSDate } from "@/lib/nepaliDate";
import DateInput from "@/components/DateInput";
import LoginClient from "@/app/login/LoginClient";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, section: "Main" },
  { href: "/tickets", label: "Tickets", icon: Ticket, section: "Main" },
  {
    href: "/payments",
    label: "Payments",
    icon: CreditCard,
    section: "Main",
    showPendingBadge: true,
  },
  {
    href: "/transactions",
    label: "Ledger",
    icon: ArrowLeftRight,
    section: "Accounts",
  },
  {
    href: "/balances",
    label: "Banks",
    icon: Landmark,
    section: "Accounts",
  },
  {
    href: "/daily-cash",
    label: "Daily Cash",
    icon: Vault,
    section: "Accounts",
  },
  { href: "/reports", label: "Reports", icon: BarChart3, section: "More" },
  { href: "/guide", label: "Guide", icon: BookOpen, section: "More" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    user,
    isLoading,
    isSaving,
    selectedDate,
    setSelectedDate,
    calendarMode,
    toggleCalendarMode,
    formatDisplayDate,
    formatRoute,
    pendingTicketsCount,
    totalPendingReceivables,
    getDailyCashSummary,
    logout,
    changePassword,
    updateCompanySettings,
    toasts,
    dismissToast,
    searchModalOpen,
    setSearchModalOpen,
    confirmDialog,
    resolveConfirm,
  } = useStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [coName, setCoName] = useState("");
  const [coTagline, setCoTagline] = useState("");
  const [coAddress, setCoAddress] = useState("");
  const [coPhone, setCoPhone] = useState("");
  const [coPan, setCoPan] = useState("");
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

  const openSettingsModal = () => {
    setCoName(state.settings.companyName || "");
    setCoTagline(state.settings.companyTagline || "");
    setCoAddress(state.settings.address || "");
    setCoPhone(state.settings.phone || "");
    setCoPan(state.settings.panNumber || "");
    setUserMenuOpen(false);
    setSettingsModalOpen(true);
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coName.trim()) return;
    const ok = await updateCompanySettings({
      companyName: coName.trim(),
      companyTagline: coTagline.trim(),
      address: coAddress.trim(),
      phone: coPhone.trim(),
      panNumber: coPan.trim(),
    });
    if (ok) setSettingsModalOpen(false);
  };

  useEffect(() => {
    try {
      document.documentElement.classList.remove("text-large");
      const savedTheme = window.localStorage.getItem("bmwt_theme") === "dark";
      if (savedTheme) {
        document.documentElement.classList.add("dark");
        const id = setTimeout(() => setDarkMode(true), 0);
        return () => clearTimeout(id);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
      }
      try {
        window.localStorage.setItem("bmwt_theme", next ? "dark" : "light");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const isAuthPage = pathname === "/login";
  const isStandaloneRoute = pathname.startsWith("/vehicle") || pathname === "/select";
  const todayCash = getDailyCashSummary(selectedDate);

  const closeSearchModal = () => {
    setSearchModalOpen(false);
    setSearchQuery("");
  };

  useEffect(() => {
    if (isAuthPage || isStandaloneRoute) return;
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
  }, [isAuthPage, isStandaloneRoute, setSearchModalOpen]);

  useEffect(() => {
    if (searchModalOpen) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
  }, [searchModalOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        tickets: state.tickets.slice(0, 4),
        transactions: state.transactions.slice(0, 4),
      };
    }
    return {
      tickets: state.tickets
        .filter(
          (t) =>
            t.ticketNumber.toLowerCase().includes(q) ||
            t.customerName.toLowerCase().includes(q) ||
            t.payingName.toLowerCase().includes(q) ||
            t.contactNumber.includes(q) ||
            `${t.fromLocation} ${t.toLocation} ${formatRoute(t.fromLocation, t.toLocation)}`
              .toLowerCase()
              .includes(q)
        )
        .slice(0, 5),
      transactions: state.transactions
        .filter(
          (tx) =>
            tx.voucherNo.toLowerCase().includes(q) ||
            tx.remarks.toLowerCase().includes(q) ||
            tx.personName.toLowerCase().includes(q) ||
            (tx.referenceNo ?? "").toLowerCase().includes(q) ||
            (tx.bankAccountName ?? "").toLowerCase().includes(q) ||
            formatBankInitials(tx.bankAccountName).toLowerCase().includes(q) ||
            tx.type.toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [searchQuery, state.tickets, state.transactions, formatRoute]);

  const renderToastStack = () => (
    <div className="toast-stack" aria-live="assertive" role="status">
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
  );

  // Vehicle Management System & Post-Login Workspace Selector render their own isolated shells
  if (isStandaloneRoute) {
    return <>{children}</>;
  }

  // Render bare login page with toast alert stack
  if (isAuthPage) {
    return (
      <>
        {children}
        {renderToastStack()}
      </>
    );
  }

  // Never render protected app chrome if not authenticated — show Sign In directly (works with SSR & client!)
  if (!isLoading && !user) {
    return (
      <>
        <LoginClient
          initialEmail=""
          initialError={null}
          nextPath={pathname && pathname !== "/login" ? pathname : "/"}
        />
        {renderToastStack()}
      </>
    );
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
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

  const hasAlerts =
    pendingTicketsCount > 0 ||
    (todayCash.variance !== null && todayCash.variance !== 0) ||
    !todayCash.isClosed;

  const initials = (user?.name || "AD")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-layout">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div
        className={`sidebar-backdrop ${mobileOpen ? "open" : ""}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Main navigation">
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
            <div className="sidebar-brand-sub">Ticket</div>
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
          {["Main", "Accounts", "More"].map((section) => {
            const items = NAV_ITEMS.filter((i) => i.section === section);
            return (
              <React.Fragment key={section}>
                <div className="sidebar-section-label">{section}</div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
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
                      {item.showPendingBadge && pendingTicketsCount > 0 && (
                        <span className="sidebar-badge" title="Pending or partially paid tickets">
                          {pendingTicketsCount}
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

      {/* Main Column */}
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
              id="global-search-trigger"
              className="topbar-search-btn"
              onClick={() => setSearchModalOpen(true)}
            >
              <Search size={16} />
              <span className="topbar-search-text">
                Search tickets, vouchers...
              </span>
              <span className="topbar-search-kbd">Ctrl + K</span>
            </button>
          </div>

          <div className="topbar-right">
            {pathname !== "/tickets" && (
              <Link href="/tickets?tab=entry" className="btn btn-primary btn-sm topbar-new-ticket-btn">
                <Plus size={15} /> New Ticket
              </Link>
            )}

            <button
              type="button"
              id="theme-toggle-btn"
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
              id="cal-mode-toggle-btn"
              className="icon-btn"
              aria-pressed={calendarMode === "BS"}
              title={
                calendarMode === "BS"
                  ? `Bikram Sambat (${formatBSDate(selectedDate, true)}) — click for AD`
                  : `Gregorian AD — click for Nepali BS (${formatBSDate(selectedDate, true)})`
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

            <DateInput
              value={selectedDate}
              onChange={(val) => val && setSelectedDate(val)}
              ariaLabel="Active business date"
              compact
              alignRight
            />

            {/* Alerts */}
            <div ref={notifRef} className="popover-wrap">
              <button
                type="button"
                id="notifications-btn"
                className="icon-btn"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
              >
                <Bell size={18} />
                {hasAlerts && <span className="notif-dot" />}
              </button>

              {notifOpen && (
                <div className="popover-menu" style={{ width: 320 }}>
                  <div className="popover-header">
                    <span className="popover-title">Accounting Alerts</span>
                    <button
                      type="button"
                      className="btn-ghost btn-xs"
                      onClick={() => setNotifOpen(false)}
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="stack-14" style={{ padding: "6px 6px 8px", gap: 8 }}>
                    {pendingTicketsCount > 0 && (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "var(--amber-bg)", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/payments");
                        }}
                      >
                        <AlertTriangle size={16} color="var(--amber-text)" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--amber-text)" }}>
                            {pendingTicketsCount} Unsettled Ticket{pendingTicketsCount > 1 ? "s" : ""}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            {formatNPR(totalPendingReceivables)} pending or partial balance due.
                          </div>
                        </div>
                      </button>
                    )}

                    {!todayCash.isClosed ? (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "var(--blue-bg)", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/daily-cash");
                        }}
                      >
                        <Info size={16} color="var(--blue-text)" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--blue-text)" }}>
                            Cash Closing Open ({formatDisplayDate(selectedDate)})
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            Expected cash: {formatNPR(todayCash.expectedClosingCash)}.
                          </div>
                        </div>
                      </button>
                    ) : todayCash.variance !== 0 ? (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "var(--red-bg)", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/daily-cash");
                        }}
                      >
                        <AlertTriangle size={16} color="var(--red-text)" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "var(--red-text)" }}>
                            Cash Variance Detected
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                            {todayCash.variance! < 0
                              ? `Short by ${formatNPR(Math.abs(todayCash.variance!))}`
                              : `Excess by ${formatNPR(todayCash.variance!)}`}
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div style={{ padding: "8px 10px", fontSize: 12.5, color: "var(--green-text)", display: "flex", gap: 8, alignItems: "center" }}>
                        <CheckCircle2 size={16} />
                        Daily cash balanced for {formatDisplayDate(selectedDate)}.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Single Admin Account Menu */}
            <div ref={userMenuRef} className="popover-wrap">
              <button
                type="button"
                id="account-menu-btn"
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
                <div className="popover-menu" style={{ width: 250 }}>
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
                    onClick={openSettingsModal}
                  >
                    <Building2 size={15} color="#1a63e0" />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Company Settings</span>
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
                Loading...
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Global Search Modal */}
      {searchModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Global search"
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
                  placeholder="Search tickets, vouchers..."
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
                Matching Tickets ({searchResults.tickets.length})
              </div>
              {searchResults.tickets.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 14 }}>
                  No matching tickets found.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
                  {searchResults.tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="popover-item"
                      style={{ border: "1px solid var(--border-light)" }}
                      onClick={() => {
                        closeSearchModal();
                        router.push(`/tickets?q=${encodeURIComponent(t.ticketNumber)}`);
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 700, color: "var(--brand-primary)", fontSize: 12.5 }}>
                        #{t.ticketNumber}
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{t.customerName}</div>
                        <div
                          style={{ fontSize: 11.5, color: "var(--text-muted)" }}
                          title={`${t.fromLocation} – ${t.toLocation}`}
                        >
                          <span className="mono" style={{ fontWeight: 600 }}>
                            {formatRoute(t.fromLocation, t.toLocation)}
                          </span>{" "}
                          · {formatDisplayDate(t.dateOfBooking)}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="num" style={{ fontWeight: 700, fontSize: 13 }}>
                          {formatNPR(t.rate)}
                        </div>
                        <span
                          className={`badge ${
                            t.paymentStatus === "Paid"
                              ? "badge-paid"
                              : t.paymentStatus === "Pending"
                              ? "badge-pending"
                              : t.paymentStatus === "Refund"
                              ? "badge-red"
                              : "badge-partial"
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
                Matching Ledger Entries ({searchResults.transactions.length})
              </div>
              {searchResults.transactions.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  No matching ledger entries found.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {searchResults.transactions.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      className="popover-item"
                      style={{ border: "1px solid var(--border-light)" }}
                      onClick={() => {
                        closeSearchModal();
                        router.push("/transactions");
                      }}
                    >
                      <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-secondary)" }}>
                        {tx.voucherNo}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {tx.remarks}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {tx.type}{" "}
                          {tx.bankAccountName ? `· ${formatBankInitials(tx.bankAccountName)}` : ""} ·{" "}
                          {formatDisplayDate(tx.date)}
                        </div>
                      </div>
                      <div className="num" style={{ fontWeight: 700, fontSize: 13 }}>
                        {formatNPR(tx.amount)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {pwModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setPwModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="card-title">Change Password</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPwModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handlePasswordSubmit}>
              <div className="modal-body stack-14">
                {pwError && (
                  <div className="callout callout-danger">
                    <AlertTriangle size={15} />
                    <span>{pwError}</span>
                  </div>
                )}
                <div className="field">
                  <label className="field-label" htmlFor="cur-pw">
                    Current Password
                  </label>
                  <input
                    id="cur-pw"
                    type="password"
                    className="input"
                    value={curPw}
                    onChange={(e) => setCurPw(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="new-pw">
                    New Password (min 8 chars)
                  </label>
                  <input
                    id="new-pw"
                    type="password"
                    className="input"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="confirm-pw">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-pw"
                    type="password"
                    className="input"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPwModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (shown on <= 900px) */}
      <nav className="mobile-bottom-nav no-print" aria-label="Mobile quick navigation">
        <Link
          href="/"
          aria-current={pathname === "/" ? "page" : undefined}
          className={`mobile-nav-item ${pathname === "/" ? "active" : ""}`}
        >
          <LayoutDashboard size={20} />
          <span>Home</span>
        </Link>
        <Link
          href="/tickets"
          aria-current={pathname.startsWith("/tickets") ? "page" : undefined}
          className={`mobile-nav-item ${pathname.startsWith("/tickets") ? "active" : ""}`}
        >
          <Ticket size={20} />
          <span>Tickets</span>
        </Link>
        <Link
          href="/payments"
          aria-current={pathname.startsWith("/payments") ? "page" : undefined}
          className={`mobile-nav-item ${pathname.startsWith("/payments") ? "active" : ""}`}
        >
          <span style={{ position: "relative", display: "inline-flex" }}>
            <CreditCard size={20} />
            {pendingTicketsCount > 0 && (
              <span className="mobile-nav-badge">{pendingTicketsCount > 99 ? "99+" : pendingTicketsCount}</span>
            )}
          </span>
          <span>Payments</span>
        </Link>
        <Link
          href="/transactions"
          aria-current={pathname.startsWith("/transactions") ? "page" : undefined}
          className={`mobile-nav-item ${pathname.startsWith("/transactions") ? "active" : ""}`}
        >
          <ArrowLeftRight size={20} />
          <span>Ledger</span>
        </Link>
        <button
          type="button"
          className={`mobile-nav-item ${mobileOpen ? "active" : ""}`}
          aria-label="Open all modules menu"
          onClick={() => setMobileOpen((v) => !v)}
        >
          <Menu size={20} />
          <span>More</span>
        </button>
      </nav>

      {/* Company Settings Modal */}
      {settingsModalOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setSettingsModalOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h2 className="card-title">Company Settings</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSettingsModalOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSettingsSubmit}>
              <div className="modal-body stack-14">
                <div className="field">
                  <label className="field-label" htmlFor="co-name">
                    Company Name <span className="field-req">*</span>
                  </label>
                  <input
                    id="co-name"
                    type="text"
                    className="input"
                    value={coName}
                    onChange={(e) => setCoName(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="co-tagline">
                    Tagline
                  </label>
                  <input
                    id="co-tagline"
                    type="text"
                    className="input"
                    value={coTagline}
                    onChange={(e) => setCoTagline(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="co-address">
                    Address
                  </label>
                  <input
                    id="co-address"
                    type="text"
                    className="input"
                    placeholder="e.g. Nepalgunj, Banke, Nepal"
                    value={coAddress}
                    onChange={(e) => setCoAddress(e.target.value)}
                  />
                </div>
                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label" htmlFor="co-phone">
                      Phone
                    </label>
                    <input
                      id="co-phone"
                      type="text"
                      className="input mono"
                      placeholder="081-XXXXXX"
                      value={coPhone}
                      onChange={(e) => setCoPhone(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="co-pan">
                      PAN / VAT No.
                    </label>
                    <input
                      id="co-pan"
                      type="text"
                      className="input mono"
                      placeholder="9-digit PAN"
                      value={coPan}
                      onChange={(e) => setCoPan(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSettingsModalOpen(false)}
                >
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

      {/* Global Custom Confirm Dialog (replaces browser window.confirm) */}
      {confirmDialog && (
        <div
          className="modal-overlay"
          role="alertdialog"
          aria-modal="true"
          aria-label={confirmDialog.title}
          onClick={(e) => e.target === e.currentTarget && resolveConfirm(false)}
        >
          <div className="modal-card" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <div className="card-title-group">
                <AlertTriangle
                  size={18}
                  color={confirmDialog.danger ? "#dc2626" : "#d97706"}
                />
                <h2 className="card-title">{confirmDialog.title}</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => resolveConfirm(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: 13.5, color: "var(--text-secondary)" }}>
              {confirmDialog.message}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => resolveConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`btn btn-sm ${confirmDialog.danger ? "btn-danger" : "btn-primary"}`}
                onClick={() => resolveConfirm(true)}
              >
                {confirmDialog.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      {renderToastStack()}
    </div>
  );
}
