"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";

interface LoginAlert {
  type: "error" | "warning" | "success" | "info";
  title: string;
  message: string;
}

interface LoginClientProps {
  initialEmail: string;
  initialError: string | null;
  nextPath: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginClient({
  initialEmail,
  initialError,
  nextPath,
}: LoginClientProps) {
  const router = useRouter();
  const { pushToast, refreshData } = useStore();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<LoginAlert | null>(() =>
    initialError
      ? {
          type: "error",
          title: "Sign In Error",
          message: initialError,
        }
      : null
  );
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setEmailError(null);
    setPasswordError(null);

    const rawEmail = (emailRef.current?.value ?? email).trim();
    const rawPassword = passwordRef.current?.value ?? password;

    if (rawEmail !== email) setEmail(rawEmail);
    if (rawPassword !== password) setPassword(rawPassword);

    let hasFieldError = false;
    if (!rawEmail) {
      setEmailError("Email address is required.");
      hasFieldError = true;
    } else if (!EMAIL_REGEX.test(rawEmail)) {
      setEmailError("Enter a valid email address.");
      hasFieldError = true;
    }

    if (!rawPassword) {
      setPasswordError("Password is required.");
      hasFieldError = true;
    } else if (rawPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters.");
      hasFieldError = true;
    }

    if (hasFieldError) {
      const msg = !rawEmail
        ? "Please enter your email address."
        : !EMAIL_REGEX.test(rawEmail)
        ? "Please enter a valid email address."
        : !rawPassword
        ? "Please enter your password."
        : "Password must be at least 6 characters long.";

      setAlert({ type: "error", title: "Check Your Login Details", message: msg });
      pushToast({ type: "error", title: "Validation Error", description: msg });
      if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: rawEmail, password: rawPassword, next: nextPath }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errTitle =
          res.status === 429
            ? "Too Many Attempts"
            : res.status === 401
            ? "Incorrect Email or Password"
            : "Sign In Failed";
        const errMsg =
          data.error || "Invalid email or password. Please verify and try again.";

        if (res.status === 401) {
          setPasswordError("Incorrect email or password.");
        }
        setAlert({ type: "error", title: errTitle, message: errMsg });
        pushToast({ type: "error", title: errTitle, description: errMsg });
        setLoading(false);
        return;
      }

      const successMsg = `Welcome back, ${data.user?.name || "Admin"}! Loading live MongoDB ledger...`;
      setAlert({ type: "success", title: "Sign In Successful", message: successMsg });
      pushToast({ type: "success", title: "Signed In", description: successMsg });

      await refreshData();
      router.replace(nextPath || "/");
    } catch {
      const msg = "Could not connect to the backend server. Please try again.";
      setAlert({ type: "error", title: "Connection Error", message: msg });
      pushToast({ type: "error", title: "Connection Error", description: msg });
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand-panel">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div className="login-brand-logo">
                <Image
                  src="/images/bmw-logo.jpg"
                  alt="Best Mid West Tours & Travel Pvt. Ltd. logo"
                  width={84}
                  height={62}
                  priority
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                />
              </div>
              <div>
                <div style={{ fontSize: 16.5, fontWeight: 800, color: "#ffffff" }}>
                  Best Mid-West
                </div>
                <div style={{ fontSize: 12, color: "#93b4e0" }}>
                  Tours &amp; Travels Pvt. Ltd
                </div>
              </div>
            </div>

            <h1 style={{ fontSize: 26, fontWeight: 800, color: "#ffffff", marginTop: 32, lineHeight: 1.25 }}>
              Ticket Sales, Bank &amp; Daily Cash Ledger
            </h1>
            <p style={{ fontSize: 13.5, color: "#b7cbe6", marginTop: 10, lineHeight: 1.6 }}>
              Live MongoDB accounting desk for ticket bookings, Muktinath Bank &amp; eSewa
              ledgers, daily manual system balance, and office cash reconciliation.
            </p>
          </div>

          <div className="login-security-note">
            <ShieldCheck size={17} color="#60a5fa" style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong style={{ color: "#e5f0ff", fontSize: 12.5 }}>Secured MongoDB Access</strong>
              <div style={{ fontSize: 11.5, color: "#98b4db", marginTop: 2 }}>
                Bcrypt password hashing · Signed JWT authentication · Rate-limited login
              </div>
            </div>
          </div>
        </div>

        <div className="login-form-panel">
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "var(--brand-navy)" }}>
              Administrator Sign In
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              Sign in with your administrator email and password
            </p>
          </div>

          {alert && (
            <div
              role="alert"
              aria-live="assertive"
              className={`callout ${
                alert.type === "error"
                  ? "callout-danger"
                  : alert.type === "warning"
                  ? "callout-warning"
                  : alert.type === "success"
                  ? "callout-success"
                  : "callout-info"
              }`}
              style={{ marginBottom: 16 }}
            >
              {alert.type === "error" ? (
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : alert.type === "warning" ? (
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : alert.type === "success" ? (
                <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : (
                <Info size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              )}
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>{alert.title}</div>
                <div style={{ marginTop: 2 }}>{alert.message}</div>
              </div>
            </div>
          )}

          <form
            method="POST"
            action="/api/auth/login"
            onSubmit={handleSubmit}
            noValidate
            className="stack-14"
          >
            <input type="hidden" name="next" value={nextPath} />

            <div className="field">
              <label className="field-label" htmlFor="login-email">
                <span>
                  Email Address <span className="field-req">*</span>
                </span>
              </label>
              <div className="search-input-wrap">
                <Mail size={15} className="search-input-icon" />
                <input
                  ref={emailRef}
                  id="login-email"
                  name="email"
                  type="email"
                  className="input"
                  style={{ borderColor: emailError ? "#dc2626" : undefined }}
                  autoComplete="username"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                    if (alert?.type === "error") setAlert(null);
                  }}
                  placeholder="Enter your email address"
                />
              </div>
              {emailError && (
                <span style={{ fontSize: 12, color: "var(--red-text)", fontWeight: 600 }}>
                  {emailError}
                </span>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="login-password">
                <span>
                  Password <span className="field-req">*</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "var(--brand-primary)",
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    padding: 0,
                  }}
                >
                  {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showPassword ? "Hide" : "Show"}
                </button>
              </label>
              <div className="search-input-wrap">
                <Lock size={15} className="search-input-icon" />
                <input
                  ref={passwordRef}
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  className="input"
                  style={{ borderColor: passwordError ? "#dc2626" : undefined }}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                    if (alert?.type === "error") setAlert(null);
                  }}
                  placeholder="Enter your password"
                />
              </div>
              {passwordError && (
                <span style={{ fontSize: 12, color: "var(--red-text)", fontWeight: 600 }}>
                  {passwordError}
                </span>
              )}
            </div>

            <button
              type="submit"
              id="login-submit-btn"
              className="btn btn-primary"
              disabled={loading}
              style={{ width: "100%", padding: "11px 16px", marginTop: 6 }}
            >
              {loading ? "Verifying Credentials..." : "Sign In"}
              {!loading && <ArrowRight size={15} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
