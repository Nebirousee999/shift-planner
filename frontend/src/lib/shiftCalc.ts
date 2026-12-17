
// frontend/src/lib/shiftCalc.ts
// Чистая логика калькулятора смен. Копия из CalculatorPage.tsx (без React).
// Используется в генераторе смен в профиле. CalculatorPage.tsx не трогаем.

export type Cycle =
  | "2/2" | "3/3" | "1/3" | "5/2" | "1/1" | "4/4" | "1/2" | "2/2/3"
  | "3/2" | "4/2" | "6/1" | "5/5"
  | "dn4" | "ddnn2" | "ddnn7" | "nn2"
  | "15/15" | "30/30" | "30/60" | "60/30"
  | "custom";

export type CustomSegment = { days: number; type: "D" | "N" | "O" };

export type CycleConfig = {
  work: number;
  off: number;
  label: string;
  pattern?: ("D" | "N" | "O")[];
};

export const CYCLES: Record<string, CycleConfig> = {
  "2/2": { work: 2, off: 2, label: "2/2" },
  "3/3": { work: 3, off: 3, label: "3/3" },
  "1/3": { work: 1, off: 3, label: "1/3" },
  "5/2": { work: 5, off: 2, label: "5/2" },
  "1/1": { work: 1, off: 1, label: "1/1" },
  "4/4": { work: 4, off: 4, label: "4/4" },
  "1/2": { work: 1, off: 2, label: "1/2" },
  "2/2/3": { work: 2, off: 3, label: "2/2/3" },
  "3/2": { work: 3, off: 2, label: "3/2" },
  "4/2": { work: 4, off: 2, label: "4/2" },
  "6/1": { work: 6, off: 1, label: "6/1" },
  "5/5": { work: 5, off: 5, label: "5/5" },
  "15/15": { work: 15, off: 15, label: "15/15" },
  "30/30": { work: 30, off: 30, label: "30/30" },
  "30/60": { work: 30, off: 60, label: "30/60" },
  "60/30": { work: 60, off: 30, label: "60/30" },
  "dn4": { work: 4, off: 0, label: "День-ночь-отсыпной-выходной 🌙", pattern: ["D", "N", "O", "O"] },
  "ddnn2": { work: 6, off: 0, label: "2 дня / 2 ночи / 2 выходных", pattern: ["D", "D", "N", "N", "O", "O"] },
  "ddnn7": { work: 7, off: 0, label: "День-день-ночь-ночь + 3 выходных", pattern: ["D", "D", "N", "N", "O", "O", "O"] },
  "nn2": { work: 4, off: 0, label: "2/2 (только ночные)", pattern: ["N", "N", "O", "O"] },
};

export type CycleState = {
  cycle: Cycle;
  customPattern?: CustomSegment[];
  customSegmentsCount?: number;
};

export type EmployeePattern = CycleState & {
  startDate: string;
};

export type ShiftTemplateLite = {
  id: string;
  startTime: string;
  endTime: string;
};

export type PlannedShift = {
  shiftDate: string;
  startTime: string;
  endTime: string;
  templateId: string;
  isNight: boolean;
};

// ────────────────────────────────────────────────────────
// Время смены
// ────────────────────────────────────────────────────────

export function getShiftHours(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return mins / 60;
}

function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function nightMinutes(start: string, end: string): number {
  let s = toMinutes(start);
  let e = toMinutes(end);
  if (e <= s) e += 24 * 60;
  let minutes = 0;
  for (let t = s; t < e; t++) {
    const hour = Math.floor((t % (24 * 60)) / 60);
    if (hour >= 22 || hour < 6) minutes++;
  }
  return minutes / 60;
}

export function isNightByDuration(start: string, end: string): boolean {
  return nightMinutes(start, end) * 2 > getShiftHours(start, end);
}

// ────────────────────────────────────────────────────────
// Цикл
// ────────────────────────────────────────────────────────

export function getEmpPattern(emp: CycleState): ("D" | "N" | "O")[] | undefined {
  if (emp.cycle === "custom") {
    if (!emp.customPattern) return undefined;
    const arr: ("D" | "N" | "O")[] = [];
    emp.customPattern.forEach((seg) => {
      for (let i = 0; i < seg.days; i++) arr.push(seg.type);
    });
    return arr.length > 0 ? arr : undefined;
  }
  return CYCLES[emp.cycle]?.pattern;
}

function dayInCycle(emp: EmployeePattern, date: Date): number | null {
  const start = new Date(emp.startDate + "T00:00:00");
  const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((current.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

  const pattern = getEmpPattern(emp);
  if (pattern) {
    const len = pattern.length;
    let idx = diffDays % len;
    if (idx < 0) idx += len;
    return idx;
  }
  const config = CYCLES[emp.cycle];
  if (!config) return null;
  const len = config.work + config.off;
  let idx = diffDays % len;
  if (idx < 0) idx += len;
  return idx;
}

export function worksOnDay(emp: EmployeePattern, date: Date): boolean {
  const pattern = getEmpPattern(emp);
  if (pattern) {
    const idx = dayInCycle(emp, date);
    if (idx === null) return false;
    return pattern[idx] !== "O";
  }
  const config = CYCLES[emp.cycle];
  if (!config) return false;
  const idx = dayInCycle(emp, date);
  if (idx === null) return false;
  return idx < config.work;
}

export function isNightDayFor(emp: EmployeePattern, date: Date): boolean {
  const pattern = getEmpPattern(emp);
  if (!pattern) return false;
  const idx = dayInCycle(emp, date);
  if (idx === null) return false;
  return pattern[idx] === "N";
}

// ────────────────────────────────────────────────────────
// Генерация смен на диапазон
// ────────────────────────────────────────────────────────

function dateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}

export function buildShifts(
  emp: EmployeePattern,
  dayTemplate: ShiftTemplateLite | null,
  nightTemplate: ShiftTemplateLite | null,
  fromStr: string,
  toStr: string,
): PlannedShift[] {
  const result: PlannedShift[] = [];
  const cursor = new Date(fromStr + "T00:00:00");
  const end = new Date(toStr + "T00:00:00");
  while (cursor <= end) {
    if (worksOnDay(emp, cursor)) {
      const isNight = isNightDayFor(emp, cursor);
      const tpl = isNight ? nightTemplate : dayTemplate;
      if (tpl) {
        result.push({
          shiftDate: dateStr(cursor),
          startTime: tpl.startTime,
          endTime: tpl.endTime,
          templateId: tpl.id,
          isNight,
        });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}
