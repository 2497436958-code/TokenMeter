import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n.js';
import { ModalDialog } from './ModalDialog.js';

interface DateRangePickerModalProps {
  open: boolean;
  onClose: () => void;
  initialFrom?: string;
  initialTo?: string;
  onApply: (fromIso: string, toIso: string) => void;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTimeStr(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function combineLocalDateTime(dateStr: string, timeStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) {
    return null;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function DateRangePickerModal({
  open,
  onClose,
  initialFrom,
  initialTo,
  onApply,
}: DateRangePickerModalProps) {
  const { m } = useI18n();
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('00:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('23:59');
  const [selectingEnd, setSelectingEnd] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const fromDt = initialFrom ? new Date(initialFrom) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
    const toDt = initialTo ? new Date(initialTo) : now;

    setStartDate(toLocalDateStr(fromDt));
    setStartTime(initialFrom ? toLocalTimeStr(fromDt) : '00:00');
    setEndDate(toLocalDateStr(toDt));
    setEndTime(toLocalTimeStr(toDt));
    setViewYear(toDt.getFullYear());
    setViewMonth(toDt.getMonth());
    setSelectingEnd(false);
    setErrorMsg(null);
  }, [open, initialFrom, initialTo]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const firstWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateStr: string; day: number } | null> = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      cells.push({ dateStr: `${viewYear}-${mStr}-${dStr}`, day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleDayClick = (dateStr: string) => {
    setErrorMsg(null);
    if (!selectingEnd) {
      setStartDate(dateStr);
      setEndDate(dateStr);
      setSelectingEnd(true);
    } else {
      if (dateStr < startDate) {
        setEndDate(startDate);
        setStartDate(dateStr);
      } else {
        setEndDate(dateStr);
      }
      setSelectingEnd(false);
    }
  };

  const applyQuickPreset = (preset: '1h' | '6h' | 'yesterday' | 'week' | 'month') => {
    const now = new Date();
    let fromDt: Date;
    let toDt = now;

    if (preset === '1h') {
      fromDt = new Date(now.getTime() - 3_600_000);
    } else if (preset === '6h') {
      fromDt = new Date(now.getTime() - 6 * 3_600_000);
    } else if (preset === 'yesterday') {
      const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      fromDt = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 0, 0);
      toDt = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 23, 59);
    } else if (preset === 'week') {
      const dow = (now.getDay() + 6) % 7; // Monday start
      fromDt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow, 0, 0);
    } else {
      fromDt = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0);
    }

    setStartDate(toLocalDateStr(fromDt));
    setStartTime(toLocalTimeStr(fromDt));
    setEndDate(toLocalDateStr(toDt));
    setEndTime(toLocalTimeStr(toDt));
    setViewYear(toDt.getFullYear());
    setViewMonth(toDt.getMonth());
    setSelectingEnd(false);
    setErrorMsg(null);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fromDt = combineLocalDateTime(startDate, startTime);
    const toDt = combineLocalDateTime(endDate, endTime);
    if (!fromDt || !toDt) {
      setErrorMsg(m.datePicker.invalidRangeError);
      return;
    }
    // Include full end minute (59.999s)
    const inclusiveTo = new Date(toDt.getTime() + 59_999);
    if (fromDt > inclusiveTo) {
      setErrorMsg(m.datePicker.startAfterEndError);
      return;
    }
    onApply(fromDt.toISOString(), inclusiveTo.toISOString());
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} title={m.datePicker.title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Quick Presets */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: '1h' as const, label: m.datePicker.preset1h },
            { id: '6h' as const, label: m.datePicker.preset6h },
            { id: 'yesterday' as const, label: m.datePicker.presetYesterday },
            { id: 'week' as const, label: m.datePicker.presetWeek },
            { id: 'month' as const, label: m.datePicker.presetMonth },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyQuickPreset(p.id)}
              className="btn-secondary text-xs !py-1 !px-2.5"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Visual Monthly Calendar */}
        <div
          className="rounded-xl p-3.5"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="btn-secondary !p-1.5"
              aria-label={m.datePicker.prevMonthAria}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold tabular-nums">
              {m.datePicker.monthYear(viewYear, viewMonth)}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="btn-secondary !p-1.5"
              aria-label={m.datePicker.nextMonthAria}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {m.datePicker.weekdays.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isEdge = cell.dateStr === startDate || cell.dateStr === endDate;
              const inRange =
                startDate &&
                endDate &&
                cell.dateStr >= startDate &&
                cell.dateStr <= endDate;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    aria-pressed={isEdge}
                    onClick={() => handleDayClick(cell.dateStr)}
                    className="h-8 rounded-lg text-xs font-mono-num cursor-pointer border-0 transition-colors font-semibold"
                    style={{
                      backgroundColor: isEdge
                        ? 'var(--accent)'
                        : inRange
                          ? 'var(--accent-soft)'
                          : 'transparent',
                      color: isEdge
                        ? 'var(--on-accent)'
                        : inRange
                          ? 'var(--accent)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {cell.day}
                  </button>
                );
            })}
          </div>
          <p className="m-0 mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {selectingEnd ? m.datePicker.hintSelectEnd : m.datePicker.hintSelectStart}
          </p>
        </div>

        {/* Minute-precision inputs */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="range-start-date" className="block text-xs font-medium mb-1">
              {m.datePicker.startLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="range-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-field tabular-nums text-xs"
              />
              <input
                aria-label={m.datePicker.startTimeAria}
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-field !w-28 tabular-nums text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="range-end-date" className="block text-xs font-medium mb-1">
              {m.datePicker.endLabel}
            </label>
            <div className="flex gap-2">
              <input
                id="range-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="input-field tabular-nums text-xs"
              />
              <input
                aria-label={m.datePicker.endTimeAria}
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input-field !w-28 tabular-nums text-xs"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
            }}
          >
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            {m.datePicker.cancel}
          </button>
          <button type="submit" className="btn-primary">
            {m.datePicker.apply}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
