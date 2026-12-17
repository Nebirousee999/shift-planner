
// frontend/src/lib/nightContinuations.ts
// Виртуальные продолжения ночных смен (endTime <= startTime) на следующем дне.
// В БД не сохраняются: hours/cost считаются по родительской смене.

export type NightContinuation = {
  id: string;
  parentShiftId: string;
  shiftDate: string;
  startTime: "00:00";
  endTime: string;
  userId: string | null;
  templateId: string | null;
  isContinuation: true;
  [key: string]: any;
};

function pad2(n: number): string { return String(n).padStart(2, "0"); }

function addDaysStr(dateStr: string, delta: number): string {
  const d = new Date(String(dateStr).slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function toMin(t: string): number {
  const [h, m] = String(t || "00:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function isWrappingNightShift(s: any): boolean {
  if (!s) return false;
  const startMins = toMin(s.startTime);
  const endMins = toMin(s.endTime);
  return endMins <= startMins && endMins > 0;
}

export function getContinuationsByDate(shifts: any[]): Map<string, NightContinuation[]> {
  const map = new Map<string, NightContinuation[]>();
  if (!Array.isArray(shifts)) return map;
  for (const s of shifts) {
    if (!s || s.isContinuation) continue;
    if (!isWrappingNightShift(s)) continue;
    const nextDate = addDaysStr(String(s.shiftDate).slice(0, 10), 1);
    const cont: NightContinuation = {
      ...s,
      id: `${s.id}__cont`,
      parentShiftId: s.id,
      shiftDate: nextDate,
      startTime: "00:00",
      endTime: s.endTime,
      isContinuation: true,
    };
    if (!map.has(nextDate)) map.set(nextDate, []);
    map.get(nextDate)!.push(cont);
  }
  return map;
}
