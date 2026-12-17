import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Info,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  CheckCircle2,
  FileEdit,
  Lock,
  Users,
  Trash2,
  Copy,
  ClipboardPaste,
  RefreshCw,
} from "lucide-react";
import { useWeeks } from "../store/weeks";
import { useShiftTemplates } from "../store/shiftTemplates";
import { useUsers } from "../store/users";
import { useVacations } from "../store/vacations";
import { useSickLeaves } from "../store/sickLeaves";
import { useLocations } from "../store/locations";
import { useAreas } from "../store/areas";
import { usePositions } from "../store/positions";
import { useOrganization } from "../store/organization";
import { useTimeOff } from "../store/timeOff"; // 👈 ИЗМЕНЕНО
import { shiftChangeRequestsApi } from "../api/shiftChangeRequests";
import { confirmDialog, alertDialog } from "../store/dialogs";
import NavBar from "../components/NavBar";
import TeamSummary from "../components/TeamSummary";
import ShiftGeneratorModal from "../components/ShiftGeneratorModal";
import { getContinuationsByDate } from "../lib/nightContinuations";

const MONTHS_RU = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];
const WEEKDAYS_RU = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function pad2(n: number): string { return String(n).padStart(2, "0"); }
function toDateStr(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
function addDaysStr(dateStr: string, delta: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
function getMonday(date: Date): Date {
  const d = new Date(date);
  const dow = d.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}
function buildMonthWeeks(year: number, month: number): Date[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(year, month + 1, 0));
  const start = getMonday(first);
  const end = new Date(last);
  const dow = end.getUTCDay();
  const tail = dow === 0 ? 0 : 7 - dow;
  end.setUTCDate(end.getUTCDate() + tail);

  const weeks: Date[][] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}
function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
const isWrappingShift = (s: any): boolean => {
  const [sh, sm] = String(s?.startTime || "00:00").split(":").map(Number);
  const [eh, em] = String(s?.endTime || "00:00").split(":").map(Number);
  return (eh * 60 + em) <= (sh * 60 + sm);
};

// Ночная смена: более половины времени приходится на 22:00–06:00.
function isNightShiftByTime(start: string, end: string): boolean {
  const toMin = (t: string) => {
    const [h, m] = String(t || "00:00").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  let s = toMin(start);
  let e = toMin(end);
  if (e <= s) e += 1440;
  const total = e - s;
  if (total <= 0) return false;
  let night = 0;
  for (let t = s; t < e; t++) {
    const hour = Math.floor((t % 1440) / 60);
    if (hour >= 22 || hour < 6) night++;
  }
  return night * 2 > total;
}

const calcHours = (start: string, end: string) => {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let m = eh * 60 + em - (sh * 60 + sm);
  if (m <= 0) m += 24 * 60;
  return m / 60;
};
const formatMoney = (n: number) =>
  new Intl.NumberFormat("ru-RU").format(n) + " ₽";

type StatusMeta = {
  label: string;
  icon: React.ElementType;
  badge: string;
  bar: string;
};
const STATUS_META: Record<string, StatusMeta> = {
  DRAFT: {
    label: "Черновик",
    icon: FileEdit,
    badge: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    bar: "bg-slate-300",
  },
  PUBLISHED: {
    label: "Опубликован",
    icon: CheckCircle2,
    badge: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    bar: "bg-emerald-500",
  },
  LOCKED: {
    label: "Заблокирован",
    icon: Lock,
    badge: "bg-red-50 text-red-700 ring-1 ring-red-200",
    bar: "bg-red-500",
  },
};

function ShiftLines({
  shifts,
  templateColorById,
  userColorById,
}: {
  shifts: any[];
  templateColorById: (id: string | null) => string;
  userColorById: (id: string | null) => string;
}) {
  if (shifts.length === 0) return null;

  // Обводка полоски смены: толщина рамки в пикселях (0 — без рамки)
  const BAR_BORDER_WIDTH = 2;

  // Обводка полоски смены: доля цвета сотрудника в рамке (0 — чёрная, 1 — чистый цвет)
  const BAR_BORDER_BLACK = 1;

  // НАСТРОЙКИ ВИДА СЕТКИ
  // Полоска смены: доля белого в цвете (0 — чистый цвет, 1 — белый)
  const BAR_WHITE = 0.6;
  // Полупрозрачная заливка дорожки:
  const FILL_SAT = 0.2; // сброшено патчем: цвет заливки = цвет сотрудника     // насыщенность: 0 — серая, 1 — исходная
  const FILL_WHITE = 0.8; // сброшено патчем: цвет заливки = цвет сотрудника   // доля белого: 0 — нет, 1 — чистый белый
  const FILL_BLACK = 1; // сброшено патчем: цвет заливки = цвет сотрудника // доля чёрного: 0.5 — текущий тёмный фон

  // Настройки ночных полосок:
  const NIGHT_DARKEN = 0.55;   // доля исходного цвета (0.5 = 50/50 с чёрным)
  const NIGHT_BAR_WHITE = 0.15; // доля белого в заливке (0 — чистый цвет, 1 — белый)
  const NIGHT_BORDER_BLACK = 0.85;

  const darken = (hex: string, k: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return "#" + Math.round(r * k).toString(16).padStart(2, "0")
      + Math.round(g * k).toString(16).padStart(2, "0")
      + Math.round(b * k).toString(16).padStart(2, "0");
  };

  const parsedShifts = shifts.map((s) => {
    const [sh, sm] = String(s.startTime).split(":").map(Number);
    const [eh, em] = String(s.endTime).split(":").map(Number);
    const rawStart = (sh || 0) * 60 + (sm || 0);
    const rawEnd = (eh || 0) * 60 + (em || 0);
    const wraps = rawEnd <= rawStart;
    const isCont = !!s.isContinuation;
    const isNight = isCont || isNightShiftByTime(s.startTime, s.endTime);

    // Ночная смена рисуется двумя частями:
    //  - на дне старта — обрезается по 24:00 (вечер 22:00–24:00);
    //  - на следующем дне — приходит как continuation (00:00–endTime).
    const drawStart = isCont ? 0 : rawStart;
    const drawEnd = isCont ? rawEnd : (wraps ? 1440 : rawEnd);

    const baseColor = userColorById(s.userId) || templateColorById(s.templateId) || "#3B82F6";
    const color = isNight ? darken(baseColor, NIGHT_DARKEN) : baseColor;

    return {
      ...s,
      startMins: drawStart,
      endMins: drawEnd,
      color,
      isNight,
      nightBarWhite: NIGHT_BAR_WHITE,
      nightBorderBlack: NIGHT_BORDER_BLACK,
    };
  });

  parsedShifts.sort((a, b) => a.startMins - b.startMins);

  const lanes: typeof parsedShifts[] = [];
  for (const shift of parsedShifts) {
    let placed = false;
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const lastShift = lane[lane.length - 1];
      if (shift.startMins >= lastShift.endMins) {
        lane.push(shift);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lanes.push([shift]);
    }
  }

    // Смешивание цвета с чёрным: k — доля исходного цвета (0.5 = 50/50 с чёрным)
  const mixWithBlack = (hex: string, k: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const nr = Math.round(r * k);
    const ng = Math.round(g * k);
    const nb = Math.round(b * k);
    return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
  };

  // Смешивание с белым: k — доля исходного цвета (0 — белый, 1 — исходный)
  const mixWithWhite = (hex: string, k: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const nr = Math.round(r * k + 255 * (1 - k));
    const ng = Math.round(g * k + 255 * (1 - k));
    const nb = Math.round(b * k + 255 * (1 - k));
    return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
  };
  // Насыщенность цвета: f — множитель (0 — серый, 1 — исходный, 2 — ярче)
  const setSaturation = (hex: string, f: number) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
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
    return `#${to(nr)}${to(ng)}${to(nb)}`;
  };
  return (
    <div className="absolute bottom-0 left-0 right-0 h-[64%] flex flex-col w-full pointer-events-none z-10">
      {lanes.map((lane, idx) => {
        const topPct = (idx / lanes.length) * 100;
        const heightPct = (1 / lanes.length) * 100;

                // Заливка промежутков: слева от смены — цвет смены, что касается слева,
        // справа — цвет смены, что касается справа. Граница — середина промежутка.
        const fillLight = (c: string) =>
          mixWithBlack(mixWithWhite(setSaturation(c, FILL_SAT), 1 - FILL_WHITE), FILL_BLACK);
        const stops: string[] = [];
        for (let i = 0; i < lane.length; i++) {
          const s = lane[i];
          const light = fillLight(s.color);
          const startPct = (s.startMins / 1440) * 100;
          const endPct = (s.endMins / 1440) * 100;

          if (i === 0) {
            stops.push(`${light} 0%`);
            stops.push(`${light} ${startPct}%`);
          } else {
            const prev = lane[i - 1];
            const prevEndPct = (prev.endMins / 1440) * 100;
            const mid = (prevEndPct + startPct) / 2;
            stops.push(`${fillLight(prev.color)} ${mid}%`);
            stops.push(`${light} ${mid}%`);
            stops.push(`${light} ${startPct}%`);
          }

          if (i === lane.length - 1) {
            stops.push(`${light} ${endPct}%`);
            stops.push(`${light} 100%`);
          }
        }

        const backgroundStyle = lane.length > 0
          ? `linear-gradient(to right, ${stops.join(", ")})`
          : "transparent";

        return (
          <div
            key={idx}
            className="absolute w-full"
            style={{
              top: `${topPct}%`,
              height: `${heightPct}%`,
              background: backgroundStyle,
            }}
          >
            {lane.map((s) => {
              const leftPct = (s.startMins / 1440) * 100;
              const widthPct = ((s.endMins - s.startMins) / 1440) * 100;

              return (
                <div
                  key={s.id}
                  className="absolute top-0 bottom-0 rounded-sm"
                  style={{
                    left: `${leftPct}%`,
                    width: `${Math.max(widthPct, 1.5)}%`,
                    backgroundColor: mixWithWhite(s.color, 1 - (s.isNight ? s.nightBarWhite : BAR_WHITE)),
                    border: `${BAR_BORDER_WIDTH}px solid ${mixWithBlack(s.color, s.isNight ? s.nightBorderBlack : BAR_BORDER_BLACK)}`,
                  }}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export default function WeeksPage() {
  const navigate = useNavigate();
  const {
    weeks, loading, error, fetchWeeks, createWeek, removeWeek, addShift,
    unpublishWeek, bulkApplyShifts,
  } = useWeeks();
  const { items: templates, fetch: fetchTemplates } = useShiftTemplates();
  const { items: users, fetch: fetchUsers, bulkUpdate } = useUsers();
  const { all: vacations, fetchAll: fetchVacations } = useVacations();
  const { all: sickLeaves, fetchAll: fetchSickLeaves } = useSickLeaves();
  const {
    activeLocationId,
    fetch: fetchLocations,
  } = useLocations();
  const { items: areas, fetch: fetchAreas } = useAreas();
  const { items: positions, fetch: fetchPositions } = usePositions();
  const { items: timeOffs, fetch: fetchTimeOffs } = useTimeOff();
  // 👇 ИЗМЕНЕНО: настройки прозрачности из организации
  const org = useOrganization((s) => s.org);

  const today = new Date();
  const [year, setYear] = useState(today.getUTCFullYear());
  const [month, setMonth] = useState(today.getUTCMonth());

  const [showForm, setShowForm] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [newDate, setNewDate] = useState(today.toISOString().slice(0, 10));
  const [creating, setCreating] = useState(false);
  const [shiftChangeDates, setShiftChangeDates] = useState<Set<string>>(new Set());

  const [clipboardWeek, setClipboardWeek] = useState<{
    startDate: string;
    shifts: any[];
  } | null>(null);

  const [visibleUserIds, setVisibleUserIds] = useState<string[] | null>(null);
  const visibleUserSet = useMemo(
    () => (visibleUserIds ? new Set(visibleUserIds) : null),
    [visibleUserIds]
  );

  const todayStr = today.toISOString().slice(0, 10);

  useEffect(() => { fetchLocations(); }, [fetchLocations]);

  useEffect(() => {
    if (!activeLocationId) return;
    fetchWeeks(activeLocationId);
    fetchTemplates();
    fetchUsers();
    fetchVacations();
    fetchSickLeaves();
    fetchAreas();
    fetchPositions();
    fetchTimeOffs();
    Promise.all([
      shiftChangeRequestsApi.incoming().catch(() => []),
      shiftChangeRequestsApi.outgoing().catch(() => []),
    ]).then(([inc, out]) => {
      const set = new Set<string>();
      for (const r of [...inc, ...out]) {
        if (r.status !== "PENDING") continue;
        set.add(String(r.oldShiftDate).slice(0, 10));
        set.add(String(r.newShiftDate).slice(0, 10));
      }
      setShiftChangeDates(set);
    });
  }, [
    activeLocationId, fetchWeeks, fetchTemplates, fetchUsers,
    fetchVacations, fetchSickLeaves, fetchAreas, fetchPositions,
  ]);

  const pendingDates = useMemo(() => {
    const set = new Set(shiftChangeDates);
    for (const t of timeOffs) {
      if (t.status === "PENDING" && t.date) {
        set.add(String(t.date).slice(0, 10));
      }
    }
    return set;
  }, [shiftChangeDates, timeOffs]);

  // ═════════════════════════════════════════════════════════
  // СВОДКА: только активная точка
  // ═════════════════════════════════════════════════════════
  // 👇 ИЗМЕНЕНО: локации (помещения) только активной точки
  const summaryAreas = useMemo(() => {
    if (!activeLocationId) return areas;
    return areas.filter((a) => a.locationId === activeLocationId);
  }, [areas, activeLocationId]);

  // 👇 ИЗМЕНЕНО: пользователи только активной точки
  // + чистим их areaIds от локаций других точек (на всякий случай)
  const summaryUsers = useMemo(() => {
    if (!activeLocationId) return users;
    const validAreaIds = new Set(summaryAreas.map((a) => a.id));
    return users
      .filter((u) => (u.locationIds ?? []).includes(activeLocationId))
      .map((u) => ({
        ...u,
        areaIds: (u.areaIds ?? []).filter((id) => validAreaIds.has(id)),
      }));
  }, [users, summaryAreas, activeLocationId]);

  // Сотрудники для модалки «Заполнить по циклу»:
  // все с активной точки + те, кому ещё не назначена ни одна локация.
  const generatorUsers = useMemo(() => {
    if (!activeLocationId) return users;
    return users.filter((u) => {
      const locIds = u.locationIds ?? [];
      return locIds.length === 0 || locIds.includes(activeLocationId);
    });
  }, [users, activeLocationId]);

  // 👇 ИЗМЕНЕНО: должности с цветом для подсветки
  const positionsForSummary = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string }>();
    positions.forEach((p) => map.set(p.name, { id: p.id, name: p.name, color: p.color }));
    summaryUsers.forEach((u) => {
      if (u.position && !map.has(u.position)) {
        map.set(u.position, {
          id: `tmp-${u.position}`,
          name: u.position,
          color: "#64748B",
        });
      }
    });
    return Array.from(map.values());
  }, [positions, summaryUsers]);

  const calendarWeeks = useMemo(
    () => buildMonthWeeks(year, month),
    [year, month]
  );
  const weeksMap = useMemo(() => {
    const map = new Map<string, (typeof weeks)[number]>();
    for (const w of weeks) map.set(String(w.weekStartDate).slice(0, 10), w);
    return map;
  }, [weeks]);

  // Продолжения ночных смен (виртуальные, на фронте)
  const continuationsByDate = useMemo(() => {
    const allShifts: any[] = [];
    for (const w of weeks) {
      for (const s of w.shifts ?? []) {
        if (visibleUserSet && !(s.userId && visibleUserSet.has(s.userId))) continue;
        allShifts.push(s);
      }
    }
    return getContinuationsByDate(allShifts);
  }, [weeks, visibleUserSet]);

  // Все смены всех недель по датам (исходные, без continuation)
  const allShiftsByDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const w of weeks) {
      for (const s of w.shifts ?? []) {
        if (visibleUserSet && !(s.userId && visibleUserSet.has(s.userId))) continue;
        const dateKey = String(s.shiftDate).slice(0, 10);
        if (!map.has(dateKey)) map.set(dateKey, []);
        map.get(dateKey)!.push(s);
      }
    }
    return map;
  }, [weeks, visibleUserSet]);


  const templateColorById = (id: string | null): string => {
    if (!id) return "#94A3B8";
    return templates.find((t) => t.id === id)?.color ?? "#94A3B8";
  };

  const userColorById = (id: string | null): string => {
    if (!id) return "#94A3B8";
    return users.find((u) => u.id === id)?.color ?? "#3B82F6";
  };

  const currentMonthStr = `${year}-${pad2(month + 1)}`;

  // 👇 ИЗМЕНЕНО: месячная статистика только по summaryUsers
  const monthUserStats = summaryUsers.map((u) => {
    const rate = u.hourlyRate ? Number(u.hourlyRate) : 0;
    let monthHours = 0;
    let monthShiftsCount = 0;

    for (const w of weeks) {
      if (!w.weekStartDate?.startsWith(currentMonthStr)) continue;
      const shifts = w.shifts?.filter((s: any) => s.userId === u.id) || [];
      monthHours += shifts.reduce(
        (acc: number, s: any) => acc + calcHours(s.startTime, s.endTime),
        0
      );
      monthShiftsCount += shifts.length;
    }

    const isVacation = vacations.some(
      (v) => v.userId === u.id && v.startDate <= todayStr && v.endDate >= todayStr
    );
    const isSick = sickLeaves.some(
      (s) => s.userId === u.id && s.startDate <= todayStr && s.endDate >= todayStr
    );
    const status = isSick ? "Больничный" : isVacation ? "Отпуск" : "Свободен";

    return {
      ...u,
      monthHours,
      monthShiftsCount,
      monthCost: monthHours * rate,
      status,
    };
  });

  const visibleMonthUserStats = visibleUserSet
    ? monthUserStats.filter((u) => visibleUserSet.has(u.id))
    : monthUserStats;
  const totalMonthShifts = visibleMonthUserStats.reduce(
    (acc, u) => acc + u.monthShiftsCount,
    0
  );
  const totalMonthCost = visibleMonthUserStats.reduce(
    (acc, u) => acc + u.monthCost,
    0
  );

  const prevMonth = () => {
    if (month === 0) { setMonth(11); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) { setMonth(0); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  };
  const goToday = () => {
    setYear(today.getUTCFullYear());
    setMonth(today.getUTCMonth());
  };

  const ensureLocation = async (): Promise<boolean> => {
    if (!activeLocationId) {
      await alertDialog("Сначала выберите или создайте точку в разделе «Точки»", {
        title: "Нет активной точки", variant: "error",
      });
      return false;
    }
    return true;
  };

  const onCreate = async () => {
    if (!(await ensureLocation())) return;
    setCreating(true);
    try {
      const week = await createWeek({
        weekStartDate: newDate,
        locationId: activeLocationId!,
      });
      setShowForm(false);
      navigate(`/weeks/${week.id}`);
    } catch (e: any) {
      alert(e.response?.data?.error ?? "Ошибка создания");
    } finally { setCreating(false); }
  };

  const onWeekClick = async (weekStart: Date) => {
    const key = toDateStr(weekStart);
    const existing = weeksMap.get(key);
    if (existing) {
      navigate(`/weeks/${existing.id}`);
    } else {
      if (!(await ensureLocation())) return;
      setCreating(true);
      try {
        const week = await createWeek({
          weekStartDate: key,
          locationId: activeLocationId!,
        });
        navigate(`/weeks/${week.id}`);
      } catch (e: any) {
        alertDialog(e.response?.data?.error ?? "Ошибка создания");
      } finally { setCreating(false); }
    }
  };

  const onDeleteWeek = async (e: React.MouseEvent, id: string, dateStr: string) => {
    e.stopPropagation();
    const ok = await confirmDialog(
      `Удалить неделю с ${dateStr}? Все смены будут удалены.`,
      { title: "Удаление", confirmLabel: "Удалить", variant: "danger" }
    );
    if (!ok) return;
    try {
      await removeWeek(id);
    } catch (err: any) {
      await alertDialog(err.response?.data?.error ?? "Ошибка удаления", { variant: "error" });
    }
  };

  const onCopyWeek = (e: React.MouseEvent, week: any) => {
    e.stopPropagation();
    if (!week || !week.shifts || week.shifts.length === 0) return;
    setClipboardWeek({
      startDate: String(week.weekStartDate).slice(0, 10),
      shifts: week.shifts.map((s: any) => ({ ...s })),
    });
  };

  const onPasteWeek = async (e: React.MouseEvent, targetStartDate: Date) => {
    e.stopPropagation();
    if (!clipboardWeek) return;
    if (!(await ensureLocation())) return;

    const targetStr = toDateStr(targetStartDate);
    let targetWeek = weeksMap.get(targetStr);

    try {
      if (!targetWeek) {
        targetWeek = await createWeek({
          weekStartDate: targetStr,
          locationId: activeLocationId!,
        });
      }

      const origStart = new Date(clipboardWeek.startDate + "T00:00:00Z");
      const newStart = new Date(targetStr + "T00:00:00Z");
      const diffDays = Math.round(
        (newStart.getTime() - origStart.getTime()) / (1000 * 60 * 60 * 24)
      );

      let successCount = 0;
      for (const shift of clipboardWeek.shifts) {
        const origShiftDate = new Date(String(shift.shiftDate).slice(0, 10) + "T00:00:00Z");
        origShiftDate.setUTCDate(origShiftDate.getUTCDate() + diffDays);
        const newShiftDate = origShiftDate.toISOString().slice(0, 10);

        await addShift({
          weekId: targetWeek.id,
          templateId: shift.templateId,
          userId: shift.userId,
          shiftDate: newShiftDate,
          startTime: shift.startTime,
          endTime: shift.endTime,
        });
        successCount++;
      }

      if (activeLocationId) await fetchWeeks(activeLocationId);
      await alertDialog(
        `Успешно вставлено ${successCount} смен(ы).\n\n${
          targetWeek.status === "PUBLISHED"
            ? "Так как неделя опубликована, изменения ушли на согласование сотрудникам."
            : ""
        }`,
        { title: "Готово", variant: "success" }
      );
    } catch (err: any) {
      await alertDialog(err.response?.data?.error ?? "Ошибка вставки", { variant: "error" });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* Заголовок */}
        <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Недели</h1>
            <p className="text-sm text-slate-500 mt-1">
              Нажмите на неделю — откроется график.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={async () => {
                if (!(await ensureLocation())) return;
                setShowGenerator(true);
              }}
              className="inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl hover:bg-slate-50 text-sm font-medium shadow-sm transition-all"
            >
              <RefreshCw className="w-4 h-4" /> Калькулятор смен
            </button>
            <button
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-2 bg-brand-600 text-white px-4 py-2.5 rounded-xl hover:bg-brand-700 text-sm font-medium shadow-sm hover:shadow transition-all"
            >
              {showForm ? (
                <><X className="w-4 h-4" /> Отмена</>
              ) : (
                <><Plus className="w-4 h-4" /> Новая неделя</>
              )}
            </button>
          </div>
        </div>

        {/* Форма создания недели */}
        {showForm && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-6 animate-fade-in">
            <h3 className="font-semibold text-slate-900 mb-1">
              Создать новую неделю
            </h3>
            <p className="text-sm text-slate-500 mb-4">
              Любая дата будет приведена к понедельнику
            </p>
            <div className="flex gap-3 items-end flex-wrap">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Дата недели
                </label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="!w-48"
                />
              </div>
              <button
                onClick={onCreate}
                disabled={creating}
                className="inline-flex items-center gap-2 bg-brand-600 text-white px-5 py-2.5 rounded-xl hover:bg-brand-700 disabled:opacity-50 text-sm font-medium shadow-sm hover:shadow transition-all"
              >
                {creating ? "Создание..." : "Создать"}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-5 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-sm font-medium transition-colors"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {/* Зеленый баннер-подсказка */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-6 flex items-start gap-3 shadow-sm animate-fade-in">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
            <FileEdit className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-sm flex-1">
            <div className="font-semibold text-emerald-900 mb-1">
              Как работать с неделями
            </div>
            <div className="text-emerald-700 leading-relaxed">
              Нажми на неделю, чтобы её отредактировать. Дублируй недели, публикуй их, чтобы сотрудники увидели своё расписание.
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════ */}
        {/* СВОДКА ЗА МЕСЯЦ — только активная точка             */}
        {/* свёрнута по умолчанию, фильтры внутри,              */}
        {/* цвета должностей из настроек                        */}
        {/* ═══════════════════════════════════════════════════ */}
        <div className="mb-6">
          <div className="mb-2 flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" />
            <span className="font-semibold text-slate-800 text-sm">
              Сводка за месяц ({MONTHS_RU[month]} {year})
            </span>
            <span className="ml-auto text-xs text-slate-500">
              {totalMonthShifts} смен · {formatMoney(totalMonthCost)}
            </span>
          </div>
          <TeamSummary
            users={summaryUsers}
            areas={summaryAreas}
            positions={positionsForSummary}
            getStat={(userId) => {
              const u = monthUserStats.find((x) => x.id === userId);
              return {
                hours: Math.round((u?.monthHours ?? 0) * 10) / 10,
                shifts: u?.monthShiftsCount ?? 0,
                cost: u?.monthCost ?? 0,
              };
            }}
            statLabel="Месяц"
            statMax={160}
            // 👇 ИЗМЕНЕНО: прозрачности из настроек организации
            headerOpacity={org?.positionHeaderOpacity ?? 70}
            rowOpacity={org?.positionRowOpacity ?? 20}
            onFilteredChange={setVisibleUserIds}
          />
        </div>

        {/* Навигация по месяцам + счётчики */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 mb-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={prevMonth}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="font-semibold text-slate-900 min-w-[160px] text-center">
              {MONTHS_RU[month]} {year}
            </div>
            <button
              onClick={nextMonth}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={goToday}
              className="ml-2 text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium transition-colors"
            >
              Сегодня
            </button>
          </div>

          <div className="flex items-center gap-4 pr-2">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">
                Смен за месяц
              </span>
              <span className="text-lg font-bold text-slate-900 leading-tight">
                {totalMonthShifts}
              </span>
            </div>
            <div className="w-px h-8 bg-slate-200" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wide">
                Затраты за месяц
              </span>
              <span className="text-lg font-bold text-emerald-600 leading-tight">
                {formatMoney(totalMonthCost)}
              </span>
            </div>
          </div>
        </div>

        {loading && <p className="text-slate-500 text-sm">Загрузка...</p>}
        {error && <p className="text-red-500 text-sm">{error}</p>}

        {/* Календарь */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[800px]">
          <div className="flex bg-slate-50 border-b border-slate-200">
            <div className="flex-1 grid grid-cols-7">
              {WEEKDAYS_RU.map((d, i) => (
                <div
                  key={d}
                  className={`py-3 text-center text-xs font-medium uppercase tracking-wide ${
                    i >= 5 ? "text-slate-400" : "text-slate-600"
                  }`}
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="w-24 sm:w-36 shrink-0 sticky right-0 z-30 border-l border-slate-200 bg-slate-50 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)]" />
          </div>

          {calendarWeeks.map((week) => {
            const weekStart = week[0];
            const key = toDateStr(weekStart);
            const existing = weeksMap.get(key);
            const meta = existing?.status ? STATUS_META[existing.status] : null;
            const StatusIcon = meta?.icon;
            const hasToday = week.some((d) => toDateStr(d) === todayStr);

            const weekShifts = (existing?.shifts || []).filter(
              (s: any) => !visibleUserSet || (s.userId && visibleUserSet.has(s.userId))
            );
            const weekCost = weekShifts.reduce((acc, s: any) => {
              const u = users.find((x) => x.id === s.userId);
              return acc + calcHours(s.startTime, s.endTime) * (u?.hourlyRate ? Number(u.hourlyRate) : 0);
            }, 0);

            return (
              <div
                key={key}
                onClick={() => onWeekClick(weekStart)}
                className={`flex w-full border-b-2 border-slate-300 last:border-0 relative text-left transition-all group cursor-pointer ${
                  hasToday ? "bg-blue-50/60" : "hover:bg-blue-50/30"
                } [outline-width:4px] [outline-style:solid] [outline-color:transparent] hover:[outline-color:#2563eb] hover:z-10`}
              >
                {meta && (
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${meta.bar}`} />
                )}

                <div className="flex-1 grid grid-cols-7">
                  {week.map((d, i) => {
                    const dateStr = toDateStr(d);
                    const isToday = dateStr === todayStr;
                    const isWeekend = i >= 5;
                    const isOtherMonth = d.getUTCMonth() !== month;
                    const dayShifts = allShiftsByDate.get(dateStr) ?? [];
                    const dayContinuations = continuationsByDate.get(dateStr) ?? [];
                    const shiftsForRender = [...dayShifts, ...dayContinuations];
                    const hasPendingRequest = pendingDates.has(dateStr);

                    const dayCost = dayShifts.reduce((acc, s) => {
                      const u = users.find((x) => x.id === s.userId);
                      return acc + calcHours(s.startTime, s.endTime) * (u?.hourlyRate ? Number(u.hourlyRate) : 0);
                    }, 0);

                    return (
                      <div
                        key={dateStr}
                        className={`relative pt-1 px-1 pb-0 flex flex-col h-full min-h-[110px] border-r border-slate-100 last:border-0 ${
                          isToday ? "bg-blue-100/60" : isWeekend ? "bg-slate-50/40" : ""
                        }`}
                      >
                        <div className="absolute top-[36%] bottom-0 left-0 right-0 bg-slate-200 z-0 pointer-events-none" />
                        <div className="absolute top-0 left-0 right-0 h-[36%] bg-white z-0 pointer-events-none" />
                        <ShiftLines shifts={shiftsForRender} templateColorById={templateColorById} userColorById={userColorById} />
                        

                        {hasPendingRequest && (
                          <span
                            className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white z-20 pointer-events-none"
                            title="Есть запрос"
                          />
                        )}

                        <div className="relative z-10 flex items-start justify-start pl-0.5 pt-0 pointer-events-none">
                          <div
                            className={`text-sm font-bold leading-none ${
                              isToday
                                ? "w-6 h-6 rounded-full bg-brand-600 flex items-center justify-center text-xs text-white"
                                : "text-white"
                            }`}
                          >
                            <span className={isToday ? "" : "text-slate-900"}>{d.getUTCDate()}</span>
                          </div>
                        </div>

                        {dayShifts.length > 0 && (
                          <div className="absolute top-[22px] left-0 right-0 z-10 px-1 flex items-center justify-start gap-1 pointer-events-none">
                            <span className="text-[10px] font-bold text-slate-700">{dayShifts.length} см.</span>
                            <span className="text-[10px] font-bold text-emerald-700">{new Intl.NumberFormat("ru-RU").format(dayCost)} ₽</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Правая колонка: статус + копировать/вставить */}
                <div className="w-24 sm:w-36 shrink-0 sticky right-0 z-20 border-l border-slate-200 bg-slate-50 flex flex-col justify-between items-center px-1 sm:px-2 py-2 text-center shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)]">
                  <div className="flex items-center justify-center gap-1 w-full mt-1">
                    {meta && StatusIcon ? (
                      <>
                        <span
                          className={`inline-flex items-center justify-center gap-1 text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-medium shadow-sm whitespace-nowrap ${meta.badge}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        {existing?.status === "DRAFT" && (
                          <button
                            onClick={(e) => onDeleteWeek(e, existing.id, key)}
                            className="text-slate-400 hover:text-red-600 hover:bg-red-100 p-1 rounded-md transition-colors shrink-0"
                            title="Удалить черновик"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">Нет графика</span>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-600 flex flex-col gap-0.5 pointer-events-none mb-1">
                    {existing && weekShifts.length > 0 ? (
                      <>
                        <span><b className="text-slate-900">{weekShifts.length}</b> смен</span>
                        <span className="text-emerald-700 font-bold">{formatMoney(weekCost)}</span>
                      </>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 mt-auto">
                    <button
                      onClick={(e) => onCopyWeek(e, existing)}
                      disabled={!existing || weekShifts.length === 0}
                      className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-md transition-colors"
                      title="Копировать все смены недели"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => onPasteWeek(e, weekStart)}
                      disabled={!clipboardWeek}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-md transition-colors"
                      title={`Вставить ${clipboardWeek ? clipboardWeek.shifts.length : 0} смен`}
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {!existing && !hasToday && (
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <span className="text-xs text-slate-500 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full border border-slate-200 shadow-sm">
                      + Создать неделю
                    </span>
                  </div>
                )}

                {existing && (
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none z-20 bg-blue-500/10">
                    <span className="text-xs text-slate-700 bg-white/95 px-3 py-1.5 rounded-full border border-slate-200 shadow-md font-medium flex items-center gap-1.5">
                      <FileEdit className="w-3.5 h-3.5 text-brand-600" />
                      Редактировать неделю
                    </span>
                  </div>
                )}
              </div>
            );
          })}
            </div>
          </div>
        </div>

        {/* Легенда */}
        <div className="flex items-center gap-4 mt-4 px-1 text-xs text-slate-500 flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-slate-300" /> Черновик
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-emerald-500" /> Опубликован
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-red-500" /> Заблокирован
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Запрос
          </div>
          <div className="flex items-center gap-1.5 ml-4">
            <div className="w-8 h-1 rounded-full bg-brand-500" /> Полоска = смена
          </div>
        </div>
      </main>

      {showGenerator && activeLocationId && (
        <ShiftGeneratorModal
          onClose={() => setShowGenerator(false)}
          users={generatorUsers}
          templates={templates}
          weeks={weeks}
          weeksMap={weeksMap}
          activeLocationId={activeLocationId}
          defaultYear={year}
          defaultMonth={month}
          createWeek={createWeek}
          unpublishWeek={unpublishWeek}
          bulkApplyShifts={bulkApplyShifts}
          fetchWeeks={fetchWeeks}
        />
      )}
    </div>
  );
}