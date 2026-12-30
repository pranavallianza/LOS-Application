'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays } from 'lucide-react';
import Calendar from 'react-calendar';

const leadDatePickerStyles = `
.lead-calendar-picker{position:relative;width:100%;min-width:0}
.lead-calendar-picker .lead-date-picker-trigger{height:39px;min-height:39px;padding:0 10px;border:1px solid #cbd9d6;border-radius:5px;background:#fff;color:#263f41;font-size:12px}
.lead-calendar-picker .lead-date-picker-trigger:disabled{background:#f1f5f4;color:#839291;cursor:not-allowed;opacity:1}
.lead-date-picker-clear{width:100%;margin-top:8px;padding:7px;border:1px solid #d4e8e2;border-radius:5px;background:#fff;color:#176e67;font:inherit;font-size:12px;cursor:pointer}
.lead-date-picker-clear:hover{background:#e5f3ef}
`;

const toCalendarDate = (value) => {
  if (!value) return null;
  const dateParts = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!dateParts) return null;

  const [, yearText, monthText, dayText] = dateParts;
  const year = Number(yearText);
  const month = Number(monthText) - 1;
  const day = Number(dayText);
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date
    : null;
};

const formatDate = (value, emptyLabel) => {
  const date = toCalendarDate(value);
  return date
    ? date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : emptyLabel;
};

const toInputDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function LeadDatePicker({
  id,
  name,
  label,
  value,
  onChange,
  min,
  max,
  calendarStartDate,
  disabled = false,
  required = false,
  className = '',
  invalid = false,
  emptyLabel = 'Select date',
  triggerStyle,
  popupPlacement = 'below',
}) {
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState(null);
  const useViewportPopover =
    popupPlacement === 'side' ||
    popupPlacement === 'above' ||
    popupPlacement === 'auto' ||
    className.includes('document-expiry-date-picker') ||
    className.includes('customer-onboarding-date-picker') ||
    className.includes('previous-employment-date-picker') ||
    className.includes('loan-history-date-picker');
  const selectedDate = toCalendarDate(value);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutsidePointerDown = (event) => {
      if (
        !containerRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) setIsOpen(false);
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !useViewportPopover) return undefined;

    const scrollContainer = containerRef.current?.closest('.los-main-content');
    if (!scrollContainer) return undefined;

    const previousOverflowY = scrollContainer.style.overflowY;
    scrollContainer.style.overflowY = 'hidden';
    return () => {
      scrollContainer.style.overflowY = previousOverflowY;
    };
  }, [isOpen, useViewportPopover]);

  const handleDateChange = (date) => {
    if (!(date instanceof Date)) return;
    onChange(toInputDate(date));
    setIsOpen(false);
  };

  const toggleCalendar = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    if (useViewportPopover) {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) {
        const width = Math.min(350, window.innerWidth - 32);
        const estimatedHeight = 400;
        const gap = 8;
        const isSidePopover = popupPlacement === 'side';
        const maxTop = Math.max(16, window.innerHeight - estimatedHeight - 16);
        const spaceAbove = rect.top - gap - 16;
        const spaceBelow = window.innerHeight - rect.bottom - gap - 16;
        const placeAbove = popupPlacement === 'above'
          || ((popupPlacement === 'auto' || className.includes('customer-onboarding-date-picker'))
            && spaceBelow < estimatedHeight
            && spaceAbove > spaceBelow);
        const hasRoomOnRight = window.innerWidth - rect.right >= width + gap + 16;
        const left = isSidePopover
          ? hasRoomOnRight
            ? rect.right + gap
            : Math.max(16, rect.left - width - gap)
          : Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
        const requestedTop = isSidePopover
          ? rect.top
          : placeAbove
            ? rect.top - estimatedHeight - gap
            : rect.bottom + gap;
        const top = Math.max(16, Math.min(requestedTop, maxTop));
        setPopoverPosition({
          position: 'fixed',
          left,
          top,
          width,
          maxHeight: 'calc(100vh - 32px)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          zIndex: 1000,
        });
      }
    }

    setIsOpen(true);
  };

  const calendarPopover = isOpen ? (
    <div
      ref={popoverRef}
      className="dob-calendar-popover"
      role="dialog"
      aria-label={`Choose ${label}`}
      style={useViewportPopover ? popoverPosition || undefined : undefined}
    >
      <Calendar
        className="loan-birth-calendar"
        value={selectedDate}
        minDate={toCalendarDate(min) || undefined}
        maxDate={toCalendarDate(max) || undefined}
        defaultActiveStartDate={selectedDate || toCalendarDate(calendarStartDate) || toCalendarDate(min) || toCalendarDate(max) || new Date()}
        onChange={handleDateChange}
        locale="en-IN"
      />
      {value && !required ? (
        <button type="button" className="lead-date-picker-clear" onClick={() => {
          onChange('');
          setIsOpen(false);
        }}>Clear date</button>
      ) : null}
    </div>
  ) : null;

  return (
    <>
      <style>{leadDatePickerStyles}</style>
      <div ref={containerRef} className={`lead-calendar-picker ${className}`.trim()}>
        <input type="hidden" name={name} value={value || ''} disabled={disabled} />
        <button
          id={id}
          type="button"
          className={`dob-picker-trigger lead-date-picker-trigger ${invalid ? 'has-error' : ''}`.trim()}
          aria-label={`Choose ${label}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-required={required}
          aria-invalid={invalid || undefined}
          data-date-picker-trigger={name}
          disabled={disabled}
          ref={triggerRef}
          style={triggerStyle}
          onClick={toggleCalendar}
        >
          <span className={value ? '' : 'dob-picker-placeholder'}>{formatDate(value, emptyLabel)}</span>
          <CalendarDays size={16} aria-hidden="true" />
        </button>
        {useViewportPopover && calendarPopover && typeof document !== 'undefined'
          ? createPortal(calendarPopover, document.body)
          : calendarPopover}
      </div>
    </>
  );
}
