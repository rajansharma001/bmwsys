"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatDDMMYYYY, formatShortDate } from "@/lib/format";
import {
  adToBs,
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BS_MONTH_NAMES,
  bsToAd,
  formatBSDate,
  getBsMonthDays,
  getBsMonthFirstWeekday,
} from "@/lib/nepaliDate";

interface DateInputProps {
  id?: string;
  value: string; // Always AD ISO YYYY-MM-DD or ""
  onChange: (isoDate: string) => void;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  compact?: boolean;
  alignRight?: boolean;
}

interface PopoverPosition {
  mode: "anchored" | "sheet";
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const AD_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const AD_MIN_YEAR = 2018;
const AD_MAX_YEAR = 2034;

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseAdIso(iso: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function getAdMonthDays(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getAdMonthFirstWeekday(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

export default function DateInput({
  id,
  value,
  onChange,
  className = "input",
  style,
  ariaLabel,
  disabled,
  allowClear = false,
  compact = false,
  alignRight = false,
}: DateInputProps) {
  const { calendarMode } = useStore();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const isBS = calendarMode === "BS";
  const todayIso = useMemo(() => getTodayIso(), []);
  const selectedBs = useMemo(() => adToBs(value), [value]);
  const todayBs = useMemo(() => adToBs(todayIso), [todayIso]);
  const selectedAd = useMemo(() => parseAdIso(value), [value]);
  const todayAd = useMemo(() => parseAdIso(todayIso), [todayIso]);

  const [viewYear, setViewYear] = useState<number>(() =>
    isBS
      ? selectedBs?.year ?? todayBs?.year ?? 2083
      : selectedAd?.year ?? todayAd?.year ?? 2026
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    isBS
      ? selectedBs?.month ?? todayBs?.month ?? 8
      : selectedAd?.month ?? todayAd?.month ?? 12
  );

  const computePosition = useCallback((): PopoverPosition => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    if (vw <= 520) {
      return {
        mode: "sheet",
        top: margin,
        left: margin,
        width: Math.min(320, vw - margin * 2),
        maxHeight: Math.max(220, vh - margin * 2),
      };
    }

    const rect = wrapRef.current?.getBoundingClientRect();
    const popWidth = Math.min(292, vw - margin * 2);
    const measuredH = popoverRef.current?.offsetHeight || 350;

    if (!rect) {
      return {
        mode: "anchored",
        top: margin,
        left: margin,
        width: popWidth,
        maxHeight: Math.max(200, vh - margin * 2),
      };
    }

    const desiredLeft = alignRight ? rect.right - popWidth : rect.left;
    const left = Math.max(margin, Math.min(desiredLeft, vw - popWidth - margin));

    const spaceBelow = vh - rect.bottom - margin - 6;
    const spaceAbove = rect.top - margin - 6;

    let top: number;
    let maxHeight: number;
    if (spaceBelow >= measuredH || spaceBelow >= spaceAbove) {
      top = Math.max(margin, Math.min(rect.bottom + 6, vh - margin - 180));
      maxHeight = Math.max(180, vh - top - margin);
    } else {
      maxHeight = Math.max(180, spaceAbove);
      const usedH = Math.min(measuredH, maxHeight);
      top = Math.max(margin, rect.top - 6 - usedH);
    }

    return { mode: "anchored", top, left, width: popWidth, maxHeight };
  }, [alignRight]);

  useLayoutEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      setPos(computePosition());
    });
    return () => cancelAnimationFrame(raf);
  }, [open, viewYear, viewMonth, computePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleReposition = (e: Event) => {
      if (e.type === "scroll" && popoverRef.current?.contains(e.target as Node)) {
        return;
      }
      setPos(computePosition());
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, computePosition]);

  const openPicker = () => {
    if (disabled) return;
    if (!open) {
      if (isBS) {
        const ref = adToBs(value) ?? adToBs(todayIso);
        if (ref) {
          setViewYear(ref.year);
          setViewMonth(ref.month);
        }
      } else {
        const ref = parseAdIso(value) ?? parseAdIso(todayIso);
        if (ref) {
          setViewYear(ref.year);
          setViewMonth(ref.month);
        }
      }
      setPos(computePosition());
    }
    setOpen((v) => !v);
  };

  const minYear = isBS ? BS_MIN_YEAR : AD_MIN_YEAR;
  const maxYear = isBS ? BS_MAX_YEAR : AD_MAX_YEAR;
  const monthNames = isBS ? BS_MONTH_NAMES : AD_MONTH_NAMES;

  const prevMonth = () => {
    if (viewMonth === 1) {
      if (viewYear > minYear) {
        setViewYear((y) => y - 1);
        setViewMonth(12);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear < maxYear) {
        setViewYear((y) => y + 1);
        setViewMonth(1);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInMonth = isBS
    ? getBsMonthDays(viewYear, viewMonth)
    : getAdMonthDays(viewYear, viewMonth);
  const firstWeekday = isBS
    ? getBsMonthFirstWeekday(viewYear, viewMonth)
    : getAdMonthFirstWeekday(viewYear, viewMonth);

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const handleSelectDay = (day: number) => {
    if (isBS) {
      const iso = bsToAd(viewYear, viewMonth, day);
      if (iso) {
        onChange(iso);
        setOpen(false);
      }
    } else {
      const iso = `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      onChange(iso);
      setOpen(false);
    }
  };

  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);

  const displayLabel = !value
    ? isBS
      ? "Select BS date"
      : "Select date"
    : isBS
    ? formatBSDate(value, compact)
    : compact
    ? formatShortDate(value)
    : formatDDMMYYYY(value);

  return (
    <div
      ref={wrapRef}
      className="bs-date-wrap"
      style={compact ? undefined : { width: "100%", ...style }}
    >
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || (isBS ? "Select Nepali BS date" : "Select date")}
        aria-expanded={open}
        className={compact ? "bs-date-trigger compact" : `${className} bs-date-trigger`}
        style={compact ? style : undefined}
        onClick={openPicker}
      >
        <Calendar size={14} color="var(--brand-primary)" style={{ flexShrink: 0 }} />
        <span className="mono" style={{ flex: 1, textAlign: "left", whiteSpace: "nowrap" }}>
          {displayLabel}
        </span>
        {allowClear && value && !disabled && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange("");
              }
            }}
            style={{ display: "inline-flex", color: "var(--text-muted)" }}
          >
            <X size={13} />
          </span>
        )}
      </button>

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          pos.mode === "sheet" ? (
            <div
              className="bs-cal-backdrop"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              <div
                ref={popoverRef}
                className="bs-cal-popover sheet"
                role="dialog"
                aria-modal="true"
                aria-label={isBS ? "Nepali Bikram Sambat Calendar" : "English Calendar"}
                style={{ width: pos.width, maxHeight: pos.maxHeight }}
              >
                <div className="bs-cal-header">
                  <button
                    type="button"
                    className="bs-cal-nav-btn"
                    onClick={prevMonth}
                    aria-label="Previous month"
                  >
                    <ChevronLeft size={15} />
                  </button>

                  <div className="bs-cal-selects">
                    <select
                      className="bs-cal-select"
                      aria-label="Month"
                      value={viewMonth}
                      onChange={(e) => setViewMonth(Number(e.target.value))}
                    >
                      {monthNames.map((name, idx) => (
                        <option key={name} value={idx + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      className="bs-cal-select mono"
                      aria-label="Year"
                      value={viewYear}
                      onChange={(e) => setViewYear(Number(e.target.value))}
                    >
                      {years.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="bs-cal-nav-btn"
                    onClick={nextMonth}
                    aria-label="Next month"
                  >
                    <ChevronRight size={15} />
                  </button>

                  <button
                    type="button"
                    className="bs-cal-nav-btn"
                    onClick={() => setOpen(false)}
                    aria-label="Close calendar"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="bs-cal-weekdays">
                  {WEEKDAYS.map((w, idx) => (
                    <div
                      key={w}
                      className="bs-cal-weekday"
                      style={{ color: idx === 6 ? "var(--red-text)" : undefined }}
                    >
                      {w}
                    </div>
                  ))}
                </div>

                <div className="bs-cal-grid">
                  {cells.map((day, idx) => {
                    if (day === null) return <div key={`empty-${idx}`} />;
                    const sel = isBS ? selectedBs : selectedAd;
                    const tod = isBS ? todayBs : todayAd;
                    const isSelected =
                      sel?.year === viewYear && sel?.month === viewMonth && sel?.day === day;
                    const isToday =
                      tod?.year === viewYear && tod?.month === viewMonth && tod?.day === day;
                    const isSaturday = idx % 7 === 6;

                    return (
                      <button
                        key={day}
                        type="button"
                        className={`bs-cal-day ${isSelected ? "selected" : ""} ${isToday ? "today" : ""}`}
                        style={{ color: !isSelected && isSaturday ? "var(--red-text)" : undefined }}
                        onClick={() => handleSelectDay(day)}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="bs-cal-footer">
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ color: "var(--brand-primary)" }}
                    onClick={() => {
                      onChange(todayIso);
                      setOpen(false);
                    }}
                  >
                    Today (
                    {isBS
                      ? todayBs
                        ? `${todayBs.monthName.slice(0, 3)} ${todayBs.day}`
                        : "BS"
                      : formatShortDate(todayIso).replace(/,\s*\d{4}$/, "")}
                    )
                  </button>
                  {allowClear && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        onChange("");
                        setOpen(false);
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              ref={popoverRef}
              className="bs-cal-popover"
              role="dialog"
              aria-label={isBS ? "Nepali Bikram Sambat Calendar" : "English Calendar"}
              style={{
                top: pos.top,
                left: pos.left,
                width: pos.width,
                maxHeight: pos.maxHeight,
              }}
            >
              <div className="bs-cal-header">
                <button
                  type="button"
                  className="bs-cal-nav-btn"
                  onClick={prevMonth}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={15} />
                </button>

                <div className="bs-cal-selects">
                  <select
                    className="bs-cal-select"
                    aria-label="Month"
                    value={viewMonth}
                    onChange={(e) => setViewMonth(Number(e.target.value))}
                  >
                    {monthNames.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="bs-cal-select mono"
                    aria-label="Year"
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                  >
                    {years.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className="bs-cal-nav-btn"
                  onClick={nextMonth}
                  aria-label="Next month"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              <div className="bs-cal-weekdays">
                {WEEKDAYS.map((w, idx) => (
                  <div
                    key={w}
                    className="bs-cal-weekday"
                    style={{ color: idx === 6 ? "var(--red-text)" : undefined }}
                  >
                    {w}
                  </div>
                ))}
              </div>

              <div className="bs-cal-grid">
                {cells.map((day, idx) => {
                  if (day === null) return <div key={`empty-${idx}`} />;
                  const sel = isBS ? selectedBs : selectedAd;
                  const tod = isBS ? todayBs : todayAd;
                  const isSelected =
                    sel?.year === viewYear && sel?.month === viewMonth && sel?.day === day;
                  const isToday =
                    tod?.year === viewYear && tod?.month === viewMonth && tod?.day === day;
                  const isSaturday = idx % 7 === 6;

                  return (
                    <button
                      key={day}
                      type="button"
                      className={`bs-cal-day ${isSelected ? "selected" : ""} ${isToday ? "today" : ""}`}
                      style={{ color: !isSelected && isSaturday ? "var(--red-text)" : undefined }}
                      onClick={() => handleSelectDay(day)}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="bs-cal-footer">
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{ color: "var(--brand-primary)" }}
                  onClick={() => {
                    onChange(todayIso);
                    setOpen(false);
                  }}
                >
                  Today (
                  {isBS
                    ? todayBs
                      ? `${todayBs.monthName.slice(0, 3)} ${todayBs.day}`
                      : "BS"
                    : formatShortDate(todayIso).replace(/,\s*\d{4}$/, "")}
                  )
                </button>
                {allowClear && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => {
                      onChange("");
                      setOpen(false);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          ),
          document.body
        )}
    </div>
  );
}
