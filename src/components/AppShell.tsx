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
  Calendar,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Database,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Ticket,
  Vault,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatNPR, formatShortDate } from "@/lib/format";
import LoginClient from "@/app/login/LoginClient";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, section: "Overview" },
  { href: "/tickets", label: "Tickets & Routes", icon: Ticket, section: "Daily Desk" },
  {
    href: "/payments",
    label: "Payments & Refunds",
    icon: CreditCard,
    section: "Daily Desk",
    showPendingBadge: true,
  },
  {
    href: "/transactions",
    label: "Cash & Bank Ledger",
    icon: ArrowLeftRight,
    section: "Accounting",
  },
  {
    href: "/balances",
    label: "Banks & System",
    icon: Landmark,
    section: "Accounting",
  },
  {
    href: "/daily-cash",
    label: "Daily Cash Closing",
    icon: Vault,
    section: "Accounting",
  },
  { href: "/reports", label: "Reports & Backup", icon: BarChart3, section: "Insights" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    user,
    isLoading,
    selectedDate,
    setSelectedDate,
    pendingTicketsCount,
    totalPendingReceivables,
    getDailyCashSummary,
    logout,
    changePassword,
    toasts,
    dismissToast,
    searchModalOpen,
    setSearchModalOpen,
  } = useStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [largeText, setLargeText] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("bmwt_text_large") === "1";
      if (saved) {
        document.documentElement.classList.add("text-large");
        const id = setTimeout(() => setLargeText(true), 0);
        return () => clearTimeout(id);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLargeText = () => {
    setLargeText((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("text-large", next);
      }
      try {
        window.localStorage.setItem("bmwt_text_large", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const isAuthPage = pathname === "/login";
  const todayCash = getDailyCashSummary(selectedDate);

  const closeSearchModal = () => {
    setSearchModalOpen(false);
    setSearchQuery("");
  };

  useEffect(() => {
    if (isAuthPage) return;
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
  }, [isAuthPage, setSearchModalOpen]);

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
            `${t.fromLocation} ${t.toLocation}`.toLowerCase().includes(q)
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
            tx.type.toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [searchQuery, state.tickets, state.transactions]);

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
            <div className="sidebar-brand-sub">Tours &amp; Travels Pvt. Ltd</div>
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
          {["Overview", "Daily Desk", "Accounting", "Insights"].map((section) => {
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
          <div className="sidebar-demo-pill">
            <div className="sidebar-demo-title">
              <Database size={14} color="#4ade80" />
              MongoDB Connected
            </div>
            <div className="sidebar-demo-sub">
              Secured JWT session · Single office counter ledger
            </div>
          </div>
          <svg
            className="sidebar-art"
            viewBox="0 0 240 46"
            fill="none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 46L36 22L68 35L114 8L158 32L194 16L240 46H0Z"
              fill="url(#mtnGrad)"
            />
            <defs>
              <linearGradient id="mtnGrad" x1="120" y1="8" x2="120" y2="46" gradientUnits="userSpaceOnUse">
                <stop stopColor="#60A5FA" />
                <stop offset="1" stopColor="#0D1D38" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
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
                Search ticket, passenger, route, voucher...
              </span>
              <span className="topbar-search-kbd">Ctrl + K</span>
            </button>
          </div>

          <div className="topbar-right">
            {pathname !== "/tickets" && (
              <Link href="/tickets" className="btn btn-primary btn-sm topbar-new-ticket-btn">
                <Plus size={15} /> New Ticket
              </Link>
            )}

            <button
              type="button"
              id="text-size-toggle-btn"
              className="icon-btn"
              aria-pressed={largeText}
              aria-label={largeText ? "Switch to normal text size" : "Switch to larger readable text"}
              title={largeText ? "Text size: Large (click for Normal)" : "Text size: Normal (click for Larger)"}
              style={{
                fontWeight: 800,
                fontSize: largeText ? 14 : 12.5,
                color: largeText ? "var(--brand-primary)" : "var(--text-secondary)",
                borderColor: largeText ? "var(--brand-primary)" : undefined,
                background: largeText ? "var(--brand-primary-soft)" : undefined,
              }}
              onClick={toggleLargeText}
            >
              Aa
            </button>

            <label className="topbar-date-wrap" title="Active business date">
              <Calendar size={14} color="#1a63e0" />
              <input
                type="date"
                aria-label="Active business date"
                className="topbar-date-input"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              />
            </label>

            {/* Alerts */}
            <div className="popover-wrap">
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
                        style={{ background: "#fef8ec", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/payments");
                        }}
                      >
                        <AlertTriangle size={16} color="#b45309" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "#78350f" }}>
                            {pendingTicketsCount} Unsettled Ticket{pendingTicketsCount > 1 ? "s" : ""}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#92400e" }}>
                            {formatNPR(totalPendingReceivables)} pending or partial balance due.
                          </div>
                        </div>
                      </button>
                    )}

                    {!todayCash.isClosed ? (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "#eff6ff", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/daily-cash");
                        }}
                      >
                        <Info size={16} color="#1a63e0" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "#1e3a8a" }}>
                            Cash Closing Open ({formatShortDate(selectedDate)})
                          </div>
                          <div style={{ fontSize: 11.5, color: "#1d4ed8" }}>
                            Expected cash: {formatNPR(todayCash.expectedClosingCash)}.
                          </div>
                        </div>
                      </button>
                    ) : todayCash.variance !== 0 ? (
                      <button
                        type="button"
                        className="popover-item"
                        style={{ background: "#fef2f2", alignItems: "flex-start" }}
                        onClick={() => {
                          setNotifOpen(false);
                          router.push("/daily-cash");
                        }}
                      >
                        <AlertTriangle size={16} color="#dc2626" style={{ marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: "#991b1b" }}>
                            Cash Variance Detected
                          </div>
                          <div style={{ fontSize: 11.5, color: "#b91c1c" }}>
                            {todayCash.variance! < 0
                              ? `Short by ${formatNPR(Math.abs(todayCash.variance!))}`
                              : `Excess by ${formatNPR(todayCash.variance!)}`}
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div style={{ padding: "8px 10px", fontSize: 12.5, color: "#0f7648", display: "flex", gap: 8, alignItems: "center" }}>
                        <CheckCircle2 size={16} />
                        Daily cash balanced for {formatShortDate(selectedDate)}.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Single Admin Account Menu */}
            <div className="popover-wrap">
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
                Loading ledger from MongoDB...
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 4 }}>
                Verifying session &amp; syncing tickets, Muktinath Bank, and daily cash balances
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
                  placeholder="Jump to 6–15 digit ticket no., voucher, passenger, or bank entry..."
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
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {t.fromLocation} – {t.toLocation} · {formatShortDate(t.dateOfBooking)}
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
                          {tx.type} {tx.bankAccountName ? `· ${tx.bankAccountName}` : ""} · {formatShortDate(tx.date)}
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
              <div>
                <h2 className="card-title">Change Admin Password</h2>
                <p className="card-subtitle">Stored securely with bcrypt (cost 12)</p>
              </div>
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

      {/* Toast Stack */}
      {renderToastStack()}
    </div>
  );
}
