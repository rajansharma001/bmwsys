"use client";

import React from "react";
import { useStore } from "@/context/StoreContext";
import { formatDateTime } from "@/lib/format";

interface PrintLetterheadProps {
  title: string;
  subtitle?: string;
  metaRight?: Array<{ label: string; value: string }>;
}

export function PrintLetterhead({
  title,
  subtitle,
  metaRight = [],
}: PrintLetterheadProps) {
  const { state, user, selectedDate, formatDisplayDate } = useStore();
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
              <span>Business Date:</span> <strong>{formatDisplayDate(selectedDate)}</strong>
            </div>
            <div>
              <span>Printed:</span> <strong>{formatDateTime(new Date().toISOString())}</strong>
            </div>
            <div>
              <span>Prepared By:</span> <strong>{user?.name || "Admin"}</strong>
            </div>
            {metaRight.map((item) => (
              <div key={item.label}>
                <span>{item.label}:</span> <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

export function PrintFooter() {
  const { state, user } = useStore();

  return (
    <footer className="print-only print-footer">
      <div className="print-signatures">
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Prepared By ({user?.name || "Admin"})</div>
        </div>
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Checked / Verified By</div>
        </div>
        <div className="print-sig-box">
          <div className="print-sig-line" />
          <div className="print-sig-label">Authorized Signature &amp; Stamp</div>
        </div>
      </div>
      <div className="print-footer-note">
        {state.settings.companyName} · Computer-generated official accounting statement
      </div>
    </footer>
  );
}
