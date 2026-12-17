import { useEffect, useState, useMemo } from "react";
import { X, AlertTriangle, Loader2, RefreshCw, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { useShiftTemplates } from "../store/shiftTemplates";
import { shiftTemplatesApi } from "../api/shiftTemplates";
import { confirmDialog, alertDialog } from "../store/dialogs";
import CyclePicker from "./CyclePicker";
import { getNorm } from "../lib/prodCalendar";
import {
  buildShifts,
  getEmpPattern,
  getShiftHours,
  nightMinutes,
  type CycleState,
  type PlannedShift,
  type ShiftTemplateLite,
} from "../lib/shiftCalc";
import { weekDates, shortDate } from "../lib/dates";
import { validateShiftTimes } from "../lib/time";

type TeamUser = {
  id: string;
  name: string;
  color: string;
  position?: string | null;
  hourlyRate?: string | null;
};

type ShiftTemplate = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  color: string;
  type: "day" | "night" | null;
};

type ScheduleWeek = {
  id: string;
  weekStartDate: string;
  status: "DRAFT" | "PUBLISHED" | "LOCKED";
  shifts?: Array<{
    id: string;
    userId: string | null;
    shiftDate: string;
    startTime: string;
    endTime: string;
    templateId: string | null;
  }>;
};

type ExistingShift = {
  id: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  templateId: string | null;
  weekId: string;
  weekStart: string;
  weekStatus: "DRAFT" | "PUBLISHED" | "LOCKED";
};

type GenShift = PlannedShift & {
  genId: string;
  status: "pending" | "keep_new" | "keep_old";
  conflictsWith: string[];
  weekId: string | null;
  weekStart: string;
  weekStatus: "DRAFT" | "PUBLISHED" | "LOCKED" | "NEW";
};

type Props = {
  onClose: () => void;
  users: TeamUser[];
  templates: ShiftTemplate[];
  weeks: ScheduleWeek[];
  weeksMap: Map<string, ScheduleWeek>;
  activeLocationId: string | null;
  defaultYear: number;
  defaultMonth: number;
  createWeek: (input: { weekStartDate: string; locationId: string }) => Promise<ScheduleWeek>;
  unpublishWeek: (id: string) => Promise<ScheduleWeek>;
  bulkApplyShifts: (input: {
    userId: string;
    create: Array<{ weekId: string; templateId?: string; shiftDate: string; startTime: string; endTime: string }>;
    deleteIds: string[];
  }) => Promise<{ created: any[]; deletedIds: string[] }>;
  fetchWeeks: (locationId?: string) => Promise<void>;
};

// ─── helpers ──────────────────────────────────────────────
function pad2(n: number): string { return String(n).padStart(2, "0"); }

function getMondayStr(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const dow = d.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, delta: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function dayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / (24 * 60 * 60 * 1000));
}

function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function shiftAbs(s: { shiftDate: string; startTime: string; endTime: string }) {
  const startMin = toMin(s.startTime);
  const endMin = toMin(s.endTime);
  const startAbs = dayOf(s.shiftDate) * 1440 + startMin;
  const duration = endMin <= startMin ? endMin + 1440 - startMin : endMin - startMin;
  return { startAbs, endAbs: startAbs + duration };
}

function shiftsOverlapAbs(a: any, b: any): boolean {
  const aa = shiftAbs(a);
  const bb = shiftAbs(b);
  return aa.startAbs < bb.endAbs && bb.startAbs < aa.endAbs;
}

function todayStr(): string {
  const d = new Date();
  return pad2(d.getFullYear()) + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat("ru-RU").format(n) + " ₽";
}

function addHoursToTime(t: string, h: number): string {
  const [hh, mm] = t.split(":").map(Number);
  const total = ((hh + h) % 24) * 60 + mm;
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

const WEEKDAYS_RU = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const MONTHS_RU_FULL = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];
const NORM_WEEK = 40;

// ════════════════════════════════════════════════════════════════
// НАСТРОЙКИ ВНЕШНЕГО ВИДА СМЕН (регулируйте коэффициенты здесь)
// ════════════════════════════════════════════════════════════════
// Насыщенность: 0 — серый, 1 — исходный цвет, >1 — ярче
const EXISTING_SHIFT_SATURATION = 0.2;
const NEW_SHIFT_SATURATION = 1.0;

// Смешивание фона смены с белым: 0 — чистый цвет, 1 — чисто белый
const EXISTING_SHIFT_WHITE_MIX = 0.3;
const NEW_SHIFT_WHITE_MIX = 0.15;

// Пунктирная обводка новых смен:
// Толщина обводки в px (0 — без обводки)
const NEW_SHIFT_BORDER_THICKNESS_PX = 3;
// Смешивание цвета обводки с белым: 0 — цвет сотрудника, 1 — белый
const NEW_SHIFT_BORDER_WHITE_MIX = 0.6;
// ════════════════════════════════════════════════════════════════

// Смешивание hex-цвета с белым: whiteMix 0 — исходный, 1 — белый
function mixWithWhite(hex: string, whiteMix: number): string {
  const k = 1 - Math.max(0, Math.min(1, whiteMix));
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const nr = Math.round(r * k + 255 * (1 - k));
  const ng = Math.round(g * k + 255 * (1 - k));
  const nb = Math.round(b * k + 255 * (1 - k));
  return "#" + nr.toString(16).padStart(2, "0") + ng.toString(16).padStart(2, "0") + nb.toString(16).padStart(2, "0");
}

// Насыщенность цвета: f 0 — серый, 1 — исходная, 2 — ярче
function setSaturation(hex: string, f: number): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  s = Math.max(0, Math.min(1, s * f));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h + 6) % 6) - 1));
  const m = l - c / 2;
  let nr = 0, ng = 0, nb = 0;
  if (d === 0) { nr = 0; ng = 0; nb = 0; }
  else if (h < 1) { nr = c; ng = x; }
  else if (h < 2) { nr = x; ng = c; }
  else if (h < 3) { ng = c; nb = x; }
  else if (h < 4) { nr = x; nb = c; }
  else if (h < 5) { nr = c; nb = x; }
  else { nr = x; nb = c; }
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return "#" + to(nr) + to(ng) + to(nb);
}

export default function ShiftGeneratorModal(props: Props) {
  const {
    onClose, users, templates, weeks, weeksMap, activeLocationId,
    defaultYear, defaultMonth, createWeek, unpublishWeek, bulkApplyShifts, fetchWeeks,
  } = props;

  const [employeeId, setEmployeeId] = useState<string>("");
  const [cycleState, setCycleState] = useState<CycleState>({ cycle: "2/2" });
  const [startDate, setStartDate] = useState<string>(todayStr());
  const [dayTemplateId, setDayTemplateId] = useState<string>("");
  const [nightTemplateId, setNightTemplateId] = useState<string>("");
  const [rangeMode, setRangeMode] = useState<"week" | "range" | "month">("month");

  const [displayYear, setDisplayYear] = useState<number>(defaultYear);
  const [displayMonth, setDisplayMonth] = useState<number>(defaultMonth);
  const [weekStart, setWeekStart] = useState<string>(() => getMondayStr(todayStr()));
  const [rangeFrom, setRangeFrom] = useState<string>("");
  const [rangeTo, setRangeTo] = useState<string>("");

  const [newTemplateType, setNewTemplateType] = useState<"day" | "night" | null>(null);

  const [genShifts, setGenShifts] = useState<GenShift[]>([]);
  const [manualDeletedIds, setManualDeletedIds] = useState<Set<string>>(new Set());
  const [skippedLocked, setSkippedLocked] = useState(0);
  const [saving, setSaving] = useState(false);
  const [highlightConflicts, setHighlightConflicts] = useState(false);
  const [tooltipInfo, setTooltipInfo] = useState<{
    periodLabel: string;
    hours: number;
    norm: number;
    overtime: number;
  } | null>(null);

  // ─── Initial employee ───────────────────────────────────
  useEffect(() => {
    if (!employeeId && users.length > 0) setEmployeeId(users[0].id);
  }, [users, employeeId]);

  // ─── Persist last used per employee ─────────────────────
  useEffect(() => {
    if (!employeeId) return;
    try {
      const saved = localStorage.getItem("shiftgen_last_" + employeeId);
      if (saved) {
        const p = JSON.parse(saved);
        if (p.cycle) setCycleState({ cycle: p.cycle, customPattern: p.customPattern, customSegmentsCount: p.customSegmentsCount });
        if (p.startDate) setStartDate(p.startDate);
        if (p.dayTemplateId) setDayTemplateId(p.dayTemplateId);
        if (p.nightTemplateId) setNightTemplateId(p.nightTemplateId);
      }
    } catch {}
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId) return;
    try {
      localStorage.setItem("shiftgen_last_" + employeeId, JSON.stringify({
        cycle: cycleState.cycle, customPattern: cycleState.customPattern, customSegmentsCount: cycleState.customSegmentsCount,
        startDate, dayTemplateId, nightTemplateId,
      }));
    } catch {}
  }, [employeeId, cycleState, startDate, dayTemplateId, nightTemplateId]);

  // ─── Range defaults ─────────────────────────────────────
  useEffect(() => {
    if (rangeMode === "range" && !rangeFrom && !rangeTo) {
      const monday = getMondayStr(todayStr());
      setRangeFrom(monday);
      setRangeTo(addDays(monday, 6));
    }
  }, [rangeMode, rangeFrom, rangeTo]);

  const computedRange = useMemo(() => {
    if (rangeMode === "week") {
      return { from: weekStart, to: addDays(weekStart, 6) };
    }
    if (rangeMode === "range") {
      const from = rangeFrom || getMondayStr(todayStr());
      const to = rangeTo || addDays(from, 6);
      return { from, to };
    }
    const first = displayYear + "-" + pad2(displayMonth + 1) + "-01";
    const lastDay = new Date(Date.UTC(displayYear, displayMonth + 1, 0)).getUTCDate();
    const last = displayYear + "-" + pad2(displayMonth + 1) + "-" + pad2(lastDay);
    return { from: first, to: last };
  }, [rangeMode, weekStart, rangeFrom, rangeTo, displayYear, displayMonth]);

  // ─── Все недели, покрывающие computedRange ──────────────
  const weeksList = useMemo<string[]>(() => {
    const out: string[] = [];
    let cur = getMondayStr(computedRange.from);
    let guard = 0;
    while (cur <= computedRange.to && guard < 100) {
      out.push(cur);
      cur = addDays(cur, 7);
      guard++;
    }
    return out;
  }, [computedRange.from, computedRange.to]);

  const displayedWeeks = weeksList;

  // ─── Навигация по периодам ──────────────────────────────
  const goPrevPeriod = () => {
    if (rangeMode === "month") {
      if (displayMonth === 0) { setDisplayMonth(11); setDisplayYear((y) => y - 1); }
      else setDisplayMonth((m) => m - 1);
    } else if (rangeMode === "week") {
      setWeekStart(addDays(weekStart, -7));
    } else {
      const from = rangeFrom || getMondayStr(todayStr());
      const to = rangeTo || addDays(from, 6);
      setRangeFrom(addDays(from, -7));
      setRangeTo(addDays(to, -7));
    }
  };

  const goNextPeriod = () => {
    if (rangeMode === "month") {
      if (displayMonth === 11) { setDisplayMonth(0); setDisplayYear((y) => y + 1); }
      else setDisplayMonth((m) => m + 1);
    } else if (rangeMode === "week") {
      setWeekStart(addDays(weekStart, 7));
    } else {
      const from = rangeFrom || getMondayStr(todayStr());
      const to = rangeTo || addDays(from, 6);
      setRangeFrom(addDays(from, 7));
      setRangeTo(addDays(to, 7));
    }
  };

  const periodTitle = useMemo(() => {
    if (rangeMode === "month") {
      return MONTHS_RU_FULL[displayMonth] + " " + displayYear;
    }
    if (rangeMode === "week") {
      const y = new Date(weekStart + "T00:00:00Z").getUTCFullYear();
      return shortDate(weekStart) + " – " + shortDate(addDays(weekStart, 6)) + " " + y;
    }
    return shortDate(computedRange.from) + " – " + shortDate(computedRange.to);
  }, [rangeMode, displayMonth, displayYear, weekStart, computedRange.from, computedRange.to]);

  // ─── Existing shifts for selected employee ──────────────
  const existingShiftsForEmployee = useMemo<ExistingShift[]>(() => {
    if (!employeeId) return [];
    const result: ExistingShift[] = [];
    for (const w of weeks) {
      for (const s of w.shifts ?? []) {
        if (s.userId !== employeeId) continue;
        const sd = String(s.shiftDate).slice(0, 10);
        result.push({
          id: s.id, shiftDate: sd, startTime: s.startTime, endTime: s.endTime,
          templateId: s.templateId,
          weekId: w.id, weekStart: getMondayStr(w.weekStartDate), weekStatus: w.status,
        });
      }
    }
    return result;
  }, [weeks, employeeId]);

  const existingForConflictCheck = useMemo(() => {
    if (!employeeId) return [];
    const from = addDays(computedRange.from, -1);
    const to = addDays(computedRange.to, 1);
    return existingShiftsForEmployee.filter(s => s.shiftDate >= from && s.shiftDate <= to);
  }, [existingShiftsForEmployee, computedRange, employeeId]);

  // ─── Cycle readiness ────────────────────────────────────
  const pattern = useMemo(() => getEmpPattern(cycleState), [cycleState]);
  const hasDayShifts = !pattern || pattern.includes("D");
  const hasNightShifts = pattern ? pattern.includes("N") : false;
  const needDayTemplate = hasDayShifts && !dayTemplateId;
  const needNightTemplate = hasNightShifts && !nightTemplateId;
  const canGenerate = !!employeeId && !!startDate && !needDayTemplate && !needNightTemplate;

  useEffect(() => {
    if (newTemplateType === "night" && !hasNightShifts) setNewTemplateType(null);
    if (newTemplateType === "day" && !hasDayShifts) setNewTemplateType(null);
  }, [hasNightShifts, hasDayShifts, newTemplateType]);

  // Автоподстановка ночного шаблона, стыкующегося с дневным
  useEffect(() => {
    if (!dayTemplateId || !hasNightShifts || nightTemplateId) return;
    const dayTpl = templates.find(t => t.id === dayTemplateId);
    if (!dayTpl) return;
    const match = templates.find(t => t.type === "night" && t.startTime === dayTpl.endTime);
    if (match) setNightTemplateId(match.id);
  }, [dayTemplateId, nightTemplateId, templates, hasNightShifts]);

  // Проверка стыковки дневного и ночного шаблонов (мёртвая зона)
  const nightStitching = useMemo(() => {
    if (!hasNightShifts) return null;
    const dayTpl = templates.find(t => t.id === dayTemplateId);
    const nightTpl = templates.find(t => t.id === nightTemplateId);
    if (!dayTpl || !nightTpl) return null;
    if (dayTpl.endTime === nightTpl.startTime) return null;
    return {
      dayEnd: dayTpl.endTime,
      nightStart: nightTpl.startTime,
      suggestNightStart: dayTpl.endTime,
      suggestNightEnd: addHoursToTime(dayTpl.endTime, 8),
    };
  }, [hasNightShifts, dayTemplateId, nightTemplateId, templates]);

  // ─── Generate ───────────────────────────────────────────
  useEffect(() => {
    if (!canGenerate) { setGenShifts([]); setSkippedLocked(0); return; }
    const dayTpl = templates.find(t => t.id === dayTemplateId) ?? null;
    const nightTpl = templates.find(t => t.id === nightTemplateId) ?? null;
    const dayTplLite: ShiftTemplateLite | null = dayTpl ? { id: dayTpl.id, startTime: dayTpl.startTime, endTime: dayTpl.endTime } : null;
    const nightTplLite: ShiftTemplateLite | null = nightTpl ? { id: nightTpl.id, startTime: nightTpl.startTime, endTime: nightTpl.endTime } : null;

    const planned = buildShifts(
      { cycle: cycleState.cycle, customPattern: cycleState.customPattern, customSegmentsCount: cycleState.customSegmentsCount, startDate },
      dayTplLite, nightTplLite,
      computedRange.from, computedRange.to
    );

    const result: GenShift[] = [];
    let skipped = 0;
    for (const p of planned) {
      const ws = getMondayStr(p.shiftDate);
      const week = weeksMap.get(ws);
      if (week && week.status === "LOCKED") { skipped++; continue; }

      const conflicts = existingForConflictCheck.filter(e => shiftsOverlapAbs(e, p));
      const hasLockedConflict = conflicts.some(c => weeksMap.get(c.weekStart)?.status === "LOCKED");
      if (hasLockedConflict) { skipped++; continue; }

      const conflictIds = conflicts.map(c => c.id);
      result.push({
        ...p,
        genId: "gen-" + result.length + "-" + Math.random().toString(36).slice(2),
        status: conflictIds.length > 0 ? "pending" : "keep_new",
        conflictsWith: conflictIds,
        weekId: week?.id ?? null,
        weekStart: ws,
        weekStatus: week?.status ?? "NEW",
      });
    }
    setGenShifts(result);
    setSkippedLocked(skipped);
    // при новой генерации ручные удаления существующих смен сбрасываем
    setManualDeletedIds(new Set());
  }, [canGenerate, employeeId, cycleState, startDate, dayTemplateId, nightTemplateId, computedRange.from, computedRange.to, existingForConflictCheck, weeksMap, templates]);

  // ─── Conflict & manual action handlers ──────────────────
  const keepExisting = (existingId: string) => {
    setManualDeletedIds(prev => {
      if (!prev.has(existingId)) return prev;
      const next = new Set(prev); next.delete(existingId); return next;
    });
    const ex = existingShiftsForEmployee.find(s => s.id === existingId);
    setGenShifts(prev => prev.map(g => {
      const overlaps = ex ? shiftsOverlapAbs(g, ex) : false;
      if (g.conflictsWith.includes(existingId) || overlaps) {
        return { ...g, status: "keep_old" };
      }
      return g;
    }));
  };

  const deleteExisting = (existingId: string) => {
    setManualDeletedIds(prev => new Set(prev).add(existingId));
    setGenShifts(prev => prev.map(g => {
      if (!g.conflictsWith.includes(existingId)) return g;
      const remaining = g.conflictsWith.filter(id => id !== existingId);
      if (g.status === "pending" && remaining.length === 0) {
        return { ...g, conflictsWith: remaining, status: "keep_new" };
      }
      return { ...g, conflictsWith: remaining };
    }));
  };

  const restoreExisting = (existingId: string) => {
    setManualDeletedIds(prev => {
      if (!prev.has(existingId)) return prev;
      const next = new Set(prev); next.delete(existingId); return next;
    });
    const ex = existingShiftsForEmployee.find(s => s.id === existingId);
    if (!ex) return;
    setGenShifts(prev => prev.map(g => {
      if (g.status === "keep_old") return g;
      if (shiftsOverlapAbs(g, ex)) {
        if (!g.conflictsWith.includes(existingId)) {
          return { ...g, conflictsWith: [...g.conflictsWith, existingId], status: "pending" };
        }
        if (g.status === "keep_new") {
          return { ...g, status: "pending" };
        }
      }
      return g;
    }));
  };

  const keepGenerated = (genId: string) => {
    setGenShifts(prev => prev.map(g => g.genId === genId ? { ...g, status: "keep_new" } : g));
  };
  const removeGenerated = (genId: string) => {
    setGenShifts(prev => prev.map(g => g.genId === genId ? { ...g, status: "keep_old" } : g));
  };
  const restoreGenerated = (genId: string) => {
    setGenShifts(prev => prev.map(g => {
      if (g.genId !== genId) return g;
      const activeConflicts = g.conflictsWith.filter(id => !manualDeletedIds.has(id));
      if (activeConflicts.length > 0) {
        return { ...g, status: "pending", conflictsWith: activeConflicts };
      }
      return { ...g, status: "keep_new", conflictsWith: [] };
    }));
  };

  const keepAllOld = () => {
    setGenShifts(prev => prev.map(g => g.status !== "keep_old" ? { ...g, status: "keep_old" } : g));
  };
  const keepAllNew = () => {
    setGenShifts(prev => prev.map(g => g.status !== "keep_new" ? { ...g, status: "keep_new" } : g));
  };

  // ─── Stats sets ─────────────────────────────────────────
  const pendingCount = genShifts.filter(g => g.status === "pending").length;
  const keptShifts = genShifts.filter(g => g.status === "keep_new");
  const keptCount = keptShifts.length;

  const deleteIds = useMemo(() => {
    const s = new Set<string>();
    for (const g of keptShifts) for (const id of g.conflictsWith) s.add(id);
    for (const id of manualDeletedIds) s.add(id);
    return [...s];
  }, [keptShifts, manualDeletedIds]);
  const deleteSet = useMemo(() => new Set(deleteIds), [deleteIds]);

  const pendingExistingIds = useMemo(() => {
    const s = new Set<string>();
    for (const g of genShifts) {
      if (g.status === "pending") {
        for (const id of g.conflictsWith) {
          if (!manualDeletedIds.has(id)) s.add(id);
        }
      }
    }
    return s;
  }, [genShifts, manualDeletedIds]);

  const canKeepAllOld = genShifts.some(g => g.status !== "keep_old");
  const canKeepAllNew = genShifts.some(g => g.status !== "keep_new");

  const genByDate = useMemo(() => {
    const m = new Map<string, GenShift>();
    for (const g of genShifts) m.set(g.shiftDate, g);
    return m;
  }, [genShifts]);

  const existingByDate = useMemo(() => {
    const m = new Map<string, ExistingShift[]>();
    for (const e of existingShiftsForEmployee) {
      if (!m.has(e.shiftDate)) m.set(e.shiftDate, []);
      m.get(e.shiftDate)!.push(e);
    }
    return m;
  }, [existingShiftsForEmployee]);

  const employee = users.find(u => u.id === employeeId);
  const employeeColor = employee?.color ?? "#3B82F6";

  // ─── Подсчёт статистики за произвольный отрезок дат ──────
  const computeStats = useMemo(() => {
    return (from: string, to: string) => {
      const rate = employee?.hourlyRate ? Number(employee.hourlyRate) : 0;
      let shifts = 0;
      let hours = 0;
      let nightShifts = 0;

      const add = (start: string, end: string) => {
        shifts += 1;
        hours += getShiftHours(start, end);
        if (nightMinutes(start, end) > 0) nightShifts += 1;
      };

      for (const e of existingShiftsForEmployee) {
        if (e.shiftDate < from || e.shiftDate > to) continue;
        if (deleteSet.has(e.id)) continue;
        add(e.startTime, e.endTime);
      }
      for (const g of keptShifts) {
        if (g.shiftDate < from || g.shiftDate > to) continue;
        add(g.startTime, g.endTime);
      }

      hours = Math.round(hours * 10) / 10;
      return { shifts, hours, nightShifts, cost: Math.round(hours * rate) };
    };
  }, [employee, existingShiftsForEmployee, deleteSet, keptShifts]);

  // ─── Верхняя статистика ─────────────────────────────────
  const topStats = useMemo(() => {
    let from: string;
    let to: string;
    let norm: number;

    if (rangeMode === "month") {
      from = computedRange.from;
      to = computedRange.to;
      const n = typeof getNorm === "function" ? getNorm(displayYear, displayMonth) : null;
      norm = n !== null && n !== undefined ? n : NORM_WEEK * Math.max(1, weeksList.length);
    } else if (rangeMode === "week") {
      from = computedRange.from;
      to = computedRange.to;
      norm = NORM_WEEK;
    } else {
      from = computedRange.from;
      to = computedRange.to;
      norm = NORM_WEEK * Math.max(1, weeksList.length);
    }

    const s = computeStats(from, to);
    const overtime = Math.round((s.hours - norm) * 10) / 10;
    return { ...s, norm, overtime };
  }, [weeksList, rangeMode, computedRange, displayYear, displayMonth, computeStats]);

  // ─── Template options (soft filter) ─────────────────────
  const dayOptions = templates.filter(t => t.type === "day" || t.type === null);
  const nightOptions = templates.filter(t => t.type === "night" || t.type === null);

  // ─── Create template ────────────────────────────────────
  const handleCreateTemplate = async (data: { name: string; startTime: string; endTime: string; type: "day" | "night" }) => {
    const created = await shiftTemplatesApi.create(data);
    await useShiftTemplates.getState().fetch();
    if (data.type === "night") setNightTemplateId(created.id);
    else setDayTemplateId(created.id);
    setNewTemplateType(null);
  };

  // ─── Apply ──────────────────────────────────────────────
  const handleApply = async () => {
    if (pendingCount > 0 || !canGenerate) return;

    const allWeekStarts = new Set<string>();
    for (const g of keptShifts) {
      allWeekStarts.add(g.weekStart);
      for (const id of g.conflictsWith) {
        const ex = existingShiftsForEmployee.find(s => s.id === id);
        if (ex) allWeekStarts.add(ex.weekStart);
      }
    }
    for (const id of manualDeletedIds) {
      const ex = existingShiftsForEmployee.find(s => s.id === id);
      if (ex) allWeekStarts.add(ex.weekStart);
    }

    const weeksToCreate: string[] = [];
    const weeksToUnpublish: string[] = [];
    for (const ws of allWeekStarts) {
      const w = weeksMap.get(ws);
      if (!w) weeksToCreate.push(ws);
      else if (w.status === "PUBLISHED") weeksToUnpublish.push(ws);
    }

    const needsConfirm = deleteIds.length > 0 || weeksToUnpublish.length > 0;
    if (needsConfirm) {
      const lines: string[] = [];
      lines.push("Будет создано смен: " + keptCount);
      if (deleteIds.length > 0) lines.push("Будет удалено/заменено существующих смен: " + deleteIds.length);
      if (weeksToUnpublish.length > 0) {
        lines.push("");
        lines.push("Опубликованные недели станут черновиками:");
        for (const ws of weeksToUnpublish) {
          lines.push("  • " + shortDate(ws) + " — сотрудники перестанут видеть расписание до повторной публикации");
        }
      }
      lines.push("");
      lines.push("Продолжить?");
      const ok2 = await confirmDialog(lines.join("\n"), {
        title: "Применение", confirmLabel: "Применить", variant: "danger",
      });
      if (!ok2) return;
    }

    setSaving(true);
    try {
      const createdWeeks: Record<string, string> = {};
      for (const ws of weeksToCreate) {
        const w = await createWeek({ weekStartDate: ws, locationId: activeLocationId! });
        createdWeeks[ws] = w.id;
      }
      for (const ws of weeksToUnpublish) {
        const w = weeksMap.get(ws);
        if (w) await unpublishWeek(w.id);
      }

      const createPayload = keptShifts.map(g => {
        let weekId = g.weekId;
        if (!weekId) weekId = createdWeeks[g.weekStart] ?? null;
        if (!weekId) {
          const w = weeksMap.get(g.weekStart);
          weekId = w?.id ?? null;
        }
        if (!weekId) throw new Error("Не удалось определить неделю для " + g.shiftDate);
        return {
          weekId, templateId: g.templateId, shiftDate: g.shiftDate,
          startTime: g.startTime, endTime: g.endTime,
        };
      });

      await bulkApplyShifts({ userId: employeeId, create: createPayload, deleteIds });
      if (activeLocationId) await fetchWeeks(activeLocationId);

      if (weeksToUnpublish.length > 0) {
        await alertDialog(
          "Недели " + weeksToUnpublish.map(ws => shortDate(ws)).join(", ") + " переведены в черновик.\n\nНе забудьте опубликовать их после проверки.",
          { title: "Готово", variant: "success" }
        );
      }
      onClose();
    } catch (e: any) {
      const msg = e?.response?.data?.error ?? e?.message ?? "Ошибка применения";
      await alertDialog(
        msg + "\n\nНедели могут остаться черновиками — опубликуйте их вручную после исправления.",
        { title: "Ошибка", variant: "error" }
      );
    } finally {
      setSaving(false);
    }
  };

  // ─── Render ─────────────────────────────────────────────
  if (users.length === 0) {
    return (
      <div className="fixed inset-0 z-[80] bg-slate-900/70 flex items-center justify-center p-4" onClick={onClose}>
        <div className="bg-white rounded-2xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
          <div className="text-lg font-bold text-slate-900 mb-2">Нет сотрудников</div>
          <p className="text-sm text-slate-600 mb-4">На этой точке пока нет сотрудников. Добавьте их в разделе «Сотрудники».</p>
          <button onClick={onClose} className="w-full bg-brand-600 text-white py-2 rounded-lg">Закрыть</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/70 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-brand-600" />
            <h2 className="font-bold text-lg text-slate-900">Калькулятор смен</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
            {/* Left: params */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Сотрудник</label>
                <select value={employeeId} onChange={e => setEmployeeId(e.target.value)} className="w-full !text-sm !py-1.5">
                  {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Цикл</label>
                <CyclePicker value={cycleState} onChange={setCycleState} />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Дата старта цикла</label>
                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full !text-sm !py-1.5" />
              </div>

              {hasDayShifts && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Дневной шаблон</label>
                    <select value={dayTemplateId} onChange={e => setDayTemplateId(e.target.value)} className="w-full !text-sm !py-1.5">
                      <option value="">— выберите —</option>
                      {dayOptions.map(t => <option key={t.id} value={t.id}>{t.name} ({t.startTime}–{t.endTime})</option>)}
                    </select>
                    {needDayTemplate && <p className="text-xs text-amber-600 mt-1">Нужен дневной шаблон для выбранного цикла</p>}
                    <button type="button" onClick={() => setNewTemplateType("day")} className="text-xs text-brand-600 hover:underline mt-1">+ свой дневной шаблон</button>
                  </div>

                  {newTemplateType === "day" && (
                    <NewTemplateForm defaultType="day" onCreate={handleCreateTemplate} onCancel={() => setNewTemplateType(null)} />
                  )}
                </>
              )}

              {hasNightShifts && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Ночной шаблон</label>
                    <select value={nightTemplateId} onChange={e => setNightTemplateId(e.target.value)} className="w-full !text-sm !py-1.5">
                      <option value="">— не нужен / выберите —</option>
                      {nightOptions.map(t => <option key={t.id} value={t.id}>{t.name} ({t.startTime}–{t.endTime})</option>)}
                    </select>
                    {needNightTemplate && <p className="text-xs text-amber-600 mt-1">В цикле есть ночные смены — выберите ночной шаблон</p>}
                    <button type="button" onClick={() => setNewTemplateType("night")} className="text-xs text-brand-600 hover:underline mt-1">+ свой ночной шаблон</button>
                  </div>

                  {newTemplateType === "night" && (
                    <NewTemplateForm
                      defaultType="night"
                      prefillStart={nightStitching?.suggestNightStart}
                      prefillEnd={nightStitching?.suggestNightEnd}
                      onCreate={handleCreateTemplate}
                      onCancel={() => setNewTemplateType(null)}
                    />
                  )}
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Диапазон</label>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setRangeMode("week")} className={"flex-1 text-xs py-1.5 rounded " + (rangeMode === "week" ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700")}>Неделя</button>
                  <button type="button" onClick={() => setRangeMode("range")} className={"flex-1 text-xs py-1.5 rounded " + (rangeMode === "range" ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700")}>Диапазон</button>
                  <button type="button" onClick={() => setRangeMode("month")} className={"flex-1 text-xs py-1.5 rounded " + (rangeMode === "month" ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700")}>Месяц</button>
                </div>
                {rangeMode === "range" && (
                  <div className="flex gap-1 mt-2">
                    <input type="date" value={rangeFrom} onChange={e => setRangeFrom(e.target.value)} className="flex-1 !text-xs !py-1" />
                    <span className="text-slate-400 self-center text-xs">—</span>
                    <input type="date" value={rangeTo} onChange={e => setRangeTo(e.target.value)} className="flex-1 !text-xs !py-1" />
                  </div>
                )}
                {rangeMode === "month" && <p className="text-xs text-slate-500 mt-1">Период: {MONTHS_RU_FULL[displayMonth]} {displayYear}</p>}
              </div>

              {skippedLocked > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 text-xs text-amber-800 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>Пропущено {skippedLocked} смен — недели заблокированы.</span>
                </div>
              )}
            </div>

            {/* Right: period nav + stats + calendar (all weeks) */}
            <div className="flex flex-col gap-3 min-w-0">
              {/* Навигация по периоду (месяц/неделя/диапазон) */}
              <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-3 py-2">
                <button onClick={goPrevPeriod} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors" title="Предыдущий период">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="font-semibold text-slate-900 text-sm">{periodTitle}</div>
                <button onClick={goNextPeriod} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors" title="Следующий период">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Статистика (как в калькуляторе) */}
              <div className="flex w-full flex-wrap justify-between items-center gap-3 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Норма</span>
                  <span className="font-bold text-slate-900">{topStats.norm} ч.</span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div
                  className="flex flex-col items-center cursor-help"
                  onMouseEnter={() => setTooltipInfo({
                    periodLabel: periodTitle,
                    hours: topStats.hours,
                    norm: topStats.norm,
                    overtime: topStats.overtime,
                  })}
                  onMouseLeave={() => setTooltipInfo(null)}
                >
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Отработано</span>
                  <span className={"font-extrabold " + (topStats.overtime > 0 ? "text-red-600" : "text-emerald-600")}>{topStats.hours} ч.</span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div
                  className="flex flex-col items-center cursor-help"
                  onMouseEnter={() => setTooltipInfo({
                    periodLabel: periodTitle,
                    hours: topStats.hours,
                    norm: topStats.norm,
                    overtime: topStats.overtime,
                  })}
                  onMouseLeave={() => setTooltipInfo(null)}
                >
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Переработка</span>
                  <span className={topStats.overtime > 0 ? "font-extrabold text-red-600" : "font-extrabold text-emerald-600"}>
                    {(topStats.overtime > 0 ? "+" : "") + topStats.overtime} ч.
                  </span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Смен</span>
                  <span className="font-bold text-slate-900">{topStats.shifts}</span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Часов</span>
                  <span className="font-bold text-slate-900">{topStats.hours}</span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Ночных</span>
                  <span className="font-bold text-slate-900">{topStats.nightShifts}</span>
                </div>
                <div className="w-px h-8 bg-slate-200 hidden sm:block" />
                <div className="flex flex-col items-center">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Затраты</span>
                  <span className="font-bold text-emerald-600">{formatMoney(topStats.cost)}</span>
                </div>
              </div>

              {/* Календарь: все недели (или одна при singleWeekView) */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="flex bg-slate-50 border-b border-slate-200">
                  <div className="flex-1 grid grid-cols-7">
                    {WEEKDAYS_RU.map((d, i) => (
                      <div key={d} className={"py-2 text-center text-[10px] font-medium uppercase tracking-wide " + (i >= 5 ? "text-slate-400" : "text-slate-600")}>{d}</div>
                    ))}
                  </div>
                  <div className="w-[90px] sm:w-[120px] shrink-0 border-l border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600 uppercase tracking-wider text-center leading-tight py-2 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)]">
                    Итого<br/>за нед.
                  </div>
                </div>

                <div className="flex flex-col">
                  {displayedWeeks.map((ws) => {
                    const datesArr = weekDates(ws);
                    const wStats = computeStats(ws, addDays(ws, 6));
                    const wOvertime = Math.round((wStats.hours - NORM_WEEK) * 10) / 10;
                    const wOver = wOvertime > 0;
                    const weekHasConflict = genShifts.some(g => g.status === "pending" && g.weekStart === ws);
                    return (
                      <div
                        key={ws}
                        className="flex w-full border-b border-slate-200 last:border-b-0 transition-colors"
                      >
                        <div className="flex-1 grid grid-cols-7">
                          {datesArr.map((dateStr) => {
                            const inRange = dateStr >= computedRange.from && dateStr <= computedRange.to;
                            const existing = existingByDate.get(dateStr) ?? [];
                            const generated = genByDate.get(dateStr);
                            const isToday = dateStr === todayStr();
                            return (
                              <DayCell
                                key={dateStr}
                                dateStr={dateStr}
                                isInRange={inRange}
                                existing={existing}
                                generated={generated}
                                isToday={isToday}
                                employeeColor={employeeColor}
                                deleteSet={deleteSet}
                                pendingExistingIds={pendingExistingIds}
                                manualDeletedIds={manualDeletedIds}
                                highlightConflicts={highlightConflicts}
                                onKeepExisting={keepExisting}
                                onDeleteExisting={deleteExisting}
                                onRestoreExisting={restoreExisting}
                                onKeepGenerated={keepGenerated}
                                onRemoveGenerated={removeGenerated}
                                onRestoreGenerated={restoreGenerated}
                              />
                            );
                          })}
                        </div>
                        <div
                          onMouseEnter={() => setTooltipInfo({
                            periodLabel: "Неделя " + shortDate(ws) + " – " + shortDate(addDays(ws, 6)),
                            hours: wStats.hours,
                            norm: NORM_WEEK,
                            overtime: wOvertime,
                          })}
                          onMouseLeave={() => setTooltipInfo(null)}
                          className={"w-[90px] sm:w-[120px] shrink-0 border-l border-slate-200 flex flex-col items-center justify-center px-2 py-2 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)] cursor-help transition-colors " +
                            (weekHasConflict && highlightConflicts ? "bg-red-50 ring-2 ring-inset ring-red-500 " : "bg-slate-50 ")}
                        >
                          <div className="text-xs sm:text-sm font-bold text-slate-900 whitespace-nowrap">{wStats.shifts} см.</div>
                          <div className={"text-xs sm:text-sm font-extrabold mt-0.5 whitespace-nowrap " + (wOver ? "text-red-600" : "text-emerald-600")}>
                            {wStats.hours} ч.
                          </div>
                          <div className="text-[9px] text-slate-400 whitespace-nowrap">норма {NORM_WEEK} ч.</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Центрированное всплывающее окно нормы/переработки */}
        {tooltipInfo && (
          <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
            <div className="bg-slate-900/95 text-white px-5 py-4 rounded-2xl shadow-2xl border border-slate-700 text-center max-w-xs animate-fade-in">
              {tooltipInfo.overtime > 0 ? (
                <>
                  <div className="flex items-center justify-center gap-2 text-red-400 font-bold text-base mb-1">
                    <AlertTriangle className="w-5 h-5" /> Переработка!
                  </div>
                  <div className="text-sm text-slate-200">{tooltipInfo.periodLabel}</div>
                  <div className="mt-2 text-sm space-y-1">
                    <div>Норма: <b>{tooltipInfo.norm} ч.</b></div>
                    <div>Отработано: <b>{tooltipInfo.hours} ч.</b></div>
                    <div className="text-red-400 font-bold">Переработка: +{tooltipInfo.overtime} ч.</div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold text-base mb-1">
                    <Check className="w-5 h-5" /> В пределах нормы
                  </div>
                  <div className="text-sm text-slate-200">{tooltipInfo.periodLabel}</div>
                  <div className="mt-2 text-sm space-y-1">
                    <div>Норма: <b>{tooltipInfo.norm} ч.</b></div>
                    <div>Отработано: <b>{tooltipInfo.hours} ч.</b></div>
                    {tooltipInfo.hours < tooltipInfo.norm && (
                      <div className="text-emerald-400">
                        Запас до нормы: {Math.round((tooltipInfo.norm - tooltipInfo.hours) * 10) / 10} ч.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 p-4 shrink-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {pendingCount > 0 ? (
              <div
                onMouseEnter={() => setHighlightConflicts(true)}
                onMouseLeave={() => setHighlightConflicts(false)}
                className="flex items-center gap-2 text-sm font-bold text-red-600 cursor-help select-none"
              >
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 animate-pulse" />
                <span>
                  Не разобрано конфликтов: <b className="underline decoration-wavy">{pendingCount}</b>. Наведите на смену и нажмите ✓ или ✕.
                </span>
              </div>
            ) : (
              <div className="text-sm text-slate-600">
                <span>Будет создано смен: <b>{keptCount}</b>{deleteIds.length > 0 && <> · удалено/заменено: <b>{deleteIds.length}</b></>}</span>
              </div>
            )}
            <div className="flex gap-2 flex-wrap">
              <button onClick={keepAllOld} disabled={!canKeepAllOld} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200 text-slate-700 hover:bg-slate-300 disabled:opacity-40">Оставить все старые</button>
              <button onClick={keepAllNew} disabled={!canKeepAllNew} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-brand-100 text-brand-700 hover:bg-brand-200 disabled:opacity-40">Оставить все новые</button>
              <button onClick={handleApply} disabled={pendingCount > 0 || !canGenerate || saving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving ? "Сохранение..." : "Применить"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── DayCell ─────────────────────────────────────────────
function DayCell({
  dateStr, isInRange, existing, generated, isToday, employeeColor,
  deleteSet, pendingExistingIds, manualDeletedIds, highlightConflicts,
  onKeepExisting, onDeleteExisting, onRestoreExisting,
  onKeepGenerated, onRemoveGenerated, onRestoreGenerated,
}: {
  dateStr: string;
  isInRange: boolean;
  existing: ExistingShift[];
  generated: GenShift | undefined;
  isToday: boolean;
  employeeColor: string;
  deleteSet: Set<string>;
  pendingExistingIds: Set<string>;
  manualDeletedIds: Set<string>;
  highlightConflicts: boolean;
  onKeepExisting: (id: string) => void;
  onDeleteExisting: (id: string) => void;
  onRestoreExisting: (id: string) => void;
  onKeepGenerated: (genId: string) => void;
  onRemoveGenerated: (genId: string) => void;
  onRestoreGenerated: (genId: string) => void;
}) {
  // Скрываем существующие, которые будут заменены keep_new-сменами (в deleteSet
  // из-за конфликта), но показываем вручную удалённые (manualDeletedIds) — их
  // можно вернуть галочкой.
  const visibleExisting = existing.filter(e => !deleteSet.has(e.id) || manualDeletedIds.has(e.id));
  const dayNum = new Date(dateStr + "T00:00:00Z").getUTCDate();

  const existingBg = mixWithWhite(setSaturation(employeeColor, EXISTING_SHIFT_SATURATION), EXISTING_SHIFT_WHITE_MIX);
  const generatedBg = mixWithWhite(setSaturation(employeeColor, NEW_SHIFT_SATURATION), NEW_SHIFT_WHITE_MIX);
  const generatedBorderColor = mixWithWhite(employeeColor, NEW_SHIFT_BORDER_WHITE_MIX);

  return (
    <div className={"relative p-1 min-h-[96px] sm:min-h-[110px] flex flex-col gap-1 border-r border-slate-100 last:border-r-0 " + (isInRange ? "bg-white" : "bg-slate-50/70 opacity-60") + (isToday ? " ring-2 ring-brand-500 ring-inset z-10" : "")}>
      <div className="flex items-center justify-between leading-none mb-0.5">
        <span className="text-xs font-bold text-slate-700">{dayNum}</span>
      </div>

      {visibleExisting.map(e => {
        const deleted = manualDeletedIds.has(e.id);
        const conflicted = !deleted && pendingExistingIds.has(e.id);
        return (
          <div
            key={e.id}
            className={"group/row relative flex-1 min-h-[30px] rounded-lg px-1.5 py-1 text-[10px] sm:text-[11px] font-semibold text-white flex items-center justify-center text-center leading-tight " +
              (deleted ? "opacity-40 line-through " : "") +
              (conflicted ? (highlightConflicts ? "ring-4 ring-red-500 shadow-lg scale-[1.03] z-30 " : "ring-2 ring-amber-400 ") : "")}
            style={{ backgroundColor: existingBg }}
          >
            <span>{e.startTime}–{e.endTime}</span>
            {e.weekStatus === "PUBLISHED" && !deleted && (
              <span className="absolute top-0.5 right-1 text-[8px] opacity-80" title="Опубликовано">●</span>
            )}
            <div className="absolute top-0.5 right-0.5 flex items-center gap-0.5 z-30 opacity-100 md:opacity-0 md:group-hover/row:opacity-100 transition-opacity">
              {deleted ? (
                <button
                  onClick={ev => { ev.stopPropagation(); onRestoreExisting(e.id); }}
                  title="Восстановить"
                  className="w-[18px] h-[18px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow"
                >
                  <Check className="w-3 h-3" />
                </button>
              ) : (
                <>
                  {conflicted && (
                    <button
                      onClick={ev => { ev.stopPropagation(); onKeepExisting(e.id); }}
                      title="Оставить"
                      className="w-[18px] h-[18px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    onClick={ev => { ev.stopPropagation(); onDeleteExisting(e.id); }}
                    title="Удалить"
                    className="w-[18px] h-[18px] rounded-full bg-rose-500 hover:bg-rose-600 text-white border-2 border-white flex items-center justify-center shadow"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}

      {generated && (
        <div
          className={"group/row relative flex-1 min-h-[30px] rounded-lg px-1.5 py-1 text-[10px] sm:text-[11px] font-semibold text-white flex items-center justify-center text-center leading-tight " +
            (generated.status === "pending" ? (highlightConflicts ? "ring-4 ring-red-500 shadow-lg scale-[1.03] z-30 " : "ring-2 ring-amber-400 ") : "") +
            (generated.status === "keep_old" ? "opacity-40 " : "")}
          style={{
            backgroundColor: generatedBg,
            borderColor: generatedBorderColor,
            borderWidth: NEW_SHIFT_BORDER_THICKNESS_PX + "px",
            borderStyle: NEW_SHIFT_BORDER_THICKNESS_PX > 0 ? "dashed" : "none",
          }}
        >
                    <span>+ {generated.startTime}–{generated.endTime}</span>
          <div className="absolute top-0.5 right-0.5 flex items-center gap-0.5 z-30 opacity-100 md:opacity-0 md:group-hover/row:opacity-100 transition-opacity">
            {generated.status === "pending" && (
              <>
                <button
                  onClick={ev => { ev.stopPropagation(); onKeepGenerated(generated.genId); }}
                  title="Оставить"
                  className="w-[18px] h-[18px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  onClick={ev => { ev.stopPropagation(); onRemoveGenerated(generated.genId); }}
                  title="Убрать"
                  className="w-[18px] h-[18px] rounded-full bg-rose-500 hover:bg-rose-600 text-white border-2 border-white flex items-center justify-center shadow"
                >
                  <X className="w-3 h-3" />
                </button>
              </>
            )}
            {generated.status === "keep_new" && (
              <button
                onClick={ev => { ev.stopPropagation(); onRemoveGenerated(generated.genId); }}
                title="Убрать"
                className="w-[18px] h-[18px] rounded-full bg-rose-500 hover:bg-rose-600 text-white border-2 border-white flex items-center justify-center shadow"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {generated.status === "keep_old" && (
              <button
                onClick={ev => { ev.stopPropagation(); onRestoreGenerated(generated.genId); }}
                title="Вернуть"
                className="w-[18px] h-[18px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow"
              >
                <Check className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── NewTemplateForm ─────────────────────────────────────
function NewTemplateForm({ defaultType, prefillStart, prefillEnd, onCreate, onCancel }: {
  defaultType: "day" | "night";
  prefillStart?: string;
  prefillEnd?: string;
  onCreate: (data: { name: string; startTime: string; endTime: string; type: "day" | "night" }) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [start, setStart] = useState(prefillStart ?? "09:00");
  const [end, setEnd] = useState(prefillEnd ?? "18:00");
  const [type, setType] = useState<"day" | "night">(defaultType);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const check = validateShiftTimes(start, end);
    if (!check.ok) { await alertDialog(check.message ?? "Неверное время", { variant: "error" }); return; }
    setBusy(true);
    try { await onCreate({ name: name.trim(), startTime: start, endTime: end, type }); }
    catch (e: any) { await alertDialog(e.response?.data?.error ?? "Ошибка создания шаблона", { variant: "error" }); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
      <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Название" className="w-full !text-xs !py-1" required />
      <div className="flex gap-1">
        <input type="time" value={start} onChange={e => setStart(e.target.value)} className="flex-1 !text-xs !py-1" required />
        <span className="text-slate-400 text-xs self-center">—</span>
        <input type="time" value={end} onChange={e => setEnd(e.target.value)} className="flex-1 !text-xs !py-1" required />
      </div>
      <select value={type} onChange={e => setType(e.target.value as "day" | "night")} className="w-full !text-xs !py-1">
        <option value="day">Дневная</option>
        <option value="night">Ночная</option>
      </select>
      <div className="flex gap-1">
        <button type="submit" disabled={busy || !name.trim()} className="flex-1 bg-emerald-600 text-white text-xs py-1.5 rounded font-medium disabled:opacity-50">{busy ? "..." : "Создать и выбрать"}</button>
        <button type="button" onClick={onCancel} className="px-2 text-slate-500 text-xs hover:bg-slate-200 rounded">Отмена</button>
      </div>
    </form>
  );
}
