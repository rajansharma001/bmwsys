"use client";

import React from "react";
import { useVehicleStore } from "@/context/VehicleContext";
import { formatDateTime } from "@/lib/format";

interface VehiclePrintHeaderProps {
  title: string;
  subtitle?: string;
  metaRight?: Array<{ label: string; value: string }>;
}

export function VehiclePrintHeader({
  title,
  subtitle,
  metaRight = [],
}: VehiclePrintHeaderProps) {
  const { state, user, todayIso, formatDisplayDate } = useVehicleStore();
  const { companyName, companyTagline, address, phone, panNumber } = state.settings;

  return (
    <header className="print-only print-letterhead">
      <div className="print-letterhead-top">
        <div className="print-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/bmw-logo.jpg"
            alt={companyName}
            className="print-logo"
          />
          <div>
            <div className="print-company-name">{companyName}</div>
            {companyTagline && (
              <div className="print-company-sub">{companyTagline}</div>
            )}
            <div className="print-company-meta">
              {address && <span>{address}</span>}
              {phone && <span>Tel: {phone}</span>}
              {panNumber && <span>PAN/VAT: {panNumber}</span>}
            </div>
          </div>
        </div>

        <div className="print-doc-meta">
          <div className="print-doc-title">{title}</div>
          {subtitle && <div className="print-doc-sub">{subtitle}</div>}
          <div className="print-meta-list">
            <div>
              <span>Report Date:</span> <strong>{formatDisplayDate(todayIso)}</strong>
            </div>
            <div>
              <span>Printed:</span> <strong suppressHydrationWarning>{formatDateTime(new Date().toISOString())}</strong>
            </div>
            <div>
              <span>Prepared By:</span> <strong>{user?.name || "Admin"}</strong>
            </div>
            {metaRight.map((m) => (
              <div key={m.label}>
                <span>{m.label}:</span> <strong>{m.value}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

export function VehiclePrintFooter() {
  const { state, user } = useVehicleStore();
  return (
    <footer className="print-only print-footer">
      <div className="print-signatures">
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Prepared By ({user?.name || "Admin"})</div>
        </div>
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Verified By</div>
        </div>
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Authorized Signature &amp; Stamp</div>
        </div>
      </div>
      <div className="print-footer-note">
        {state.settings.companyName} · Vehicle Management System (VMS) Financial Statement
      </div>
    </footer>
  );
}
