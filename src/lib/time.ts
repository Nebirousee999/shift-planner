// ������� ���� ����� "08:00" � "15:00" (��������� ������ �����)
export function hoursBetween(start: string, end: string): number {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    let minutes = eh * 60 + em - (sh * 60 + sm);
    if (minutes <= 0) minutes += 24 * 60; // ������ ����� ����� �������
    return minutes / 60;
}

// ���������� ����������� ������, � ������� �������� ����
export function getMonday(dateStr: string): string {
    const d = new Date(dateStr + "T00:00:00Z");
    const day = d.getUTCDay(); // 0=Sun, 1=Mon...
    const diff = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diff);
    return d.toISOString().slice(0, 10);
}

// ����� �� ���� ������ ������ (weekStart � �����������)
export function isWithinWeek(shiftDate: string, weekStart: string): boolean {
    const start = new Date(weekStart + "T00:00:00Z").getTime();
    const end = start + 7 * 24 * 3600 * 1000;
    const t = new Date(shiftDate + "T00:00:00Z").getTime();
    return t >= start && t < end;
}

// �������� Date ��� ������ � "YYYY-MM-DD"
export function toDateStr(value: Date | string): string {
    if (typeof value === "string") return value.slice(0, 10);
    return value.toISOString().slice(0, 10);
}

// ���� �� ����������� �� ������� ����� ����� ������� � ���� ����
export function shiftsOverlap(
    a: { date: string; start: string; end: string },
    b: { date: string; start: string; end: string },
): boolean {
    if (a.date !== b.date) return false;
    const toMins = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    let s1 = toMins(a.start), e1 = toMins(a.end);
    let s2 = toMins(b.start), e2 = toMins(b.end);
    if (e1 <= s1) e1 += 24 * 60; // Ночная смена
    if (e2 <= s2) e2 += 24 * 60;
    return s1 < e2 && s2 < e1;
}

// Пересечение смен как абсолютных интервалов — ловит смены через полночь
// между соседними датами: ночная на D (22:00–06:00) пересекается с дневной
// на D+1 (05:00–13:00), и наоборот. Нормализация:
//   start_abs = dateDays * 1440 + startMin
//   end_abs   = start_abs + duration (с учётом перехода через полночь)
// Две смены пересекаются, если s1_abs < e2_abs && s2_abs < e1_abs.
export function shiftsOverlapAbsolute(
    a: { date: string; start: string; end: string },
    b: { date: string; start: string; end: string },
): boolean {
    const dayOf = (d: string): number => {
        const [y, m, day] = d.split("-").map(Number);
        return Math.floor(Date.UTC(y, m - 1, day) / (24 * 60 * 60 * 1000));
    };
    const toMins = (t: string): number => {
        const [h, m] = t.split(":").map(Number);
        return h * 60 + m;
    };
    const toAbs = (s: { date: string; start: string; end: string }) => {
        const startMin = toMins(s.start);
        const endMin = toMins(s.end);
        const startAbs = dayOf(s.date) * 1440 + startMin;
        const duration = endMin <= startMin ? endMin + 1440 - startMin : endMin - startMin;
        return { startAbs, endAbs: startAbs + duration };
    };
    const aa = toAbs(a);
    const bb = toAbs(b);
    return aa.startAbs < bb.endAbs && bb.startAbs < aa.endAbs;
}