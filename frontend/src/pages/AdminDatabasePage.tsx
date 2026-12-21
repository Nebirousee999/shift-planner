import { useEffect, useState, useMemo, useRef } from "react";
import { Database, Search, Filter, Loader2, Users, X, Trash2, Shield, User, CalendarDays, ChevronLeft, ChevronRight, Mail } from "lucide-react";
import { adminApi, type AdminUserInfo } from "../api/admin";
import NavBar from "../components/NavBar";
import { confirmDialog, alertDialog } from "../store/dialogs";
import EmailLogsModal from "../components/EmailLogsModal";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Владелец",
  MANAGER: "Менеджер",
  EMPLOYEE: "Сотрудник",
};

const ROLE_COLORS: Record<string, string> = {
  OWNER: "bg-violet-100 text-violet-700 ring-violet-200",
  MANAGER: "bg-blue-100 text-blue-700 ring-blue-200",
  EMPLOYEE: "bg-slate-100 text-slate-700 ring-slate-200",
};

const toLocalDateStr = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const MONTHS_RU_CAL = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];
const WEEKDAYS_RU_CAL = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function buildCalendarCells(year: number, month: number): { dateStr: string; dayNum: number; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const startDow = (first.getDay() + 6) % 7; // 0 = Пн
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: { dateStr: string; dayNum: number; inMonth: boolean }[] = [];

  const prevMonthDays = new Date(year, month, 0).getDate();
  for (let i = startDow - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const dt = new Date(year, month - 1, d);
    cells.push({ dateStr: toLocalDateStr(dt), dayNum: d, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month, d);
    cells.push({ dateStr: toLocalDateStr(dt), dayNum: d, inMonth: true });
  }
  const total = Math.ceil((startDow + daysInMonth) / 7) * 7;
  let nextDay = 1;
  while (cells.length < total) {
    const dt = new Date(year, month + 1, nextDay++);
    cells.push({ dateStr: toLocalDateStr(dt), dayNum: dt.getDate(), inMonth: false });
  }
  return cells;
}

function formatRuShort(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  return `${d}.${m}.${y}`;
}

type TariffKey = "free" | "pro_trial" | "pro" | "biz";

function getTariffInfo(row: AdminUserInfo): { key: TariffKey; label: string; cls: string; title: string } {
  const now = new Date();
  const trialActive = !!row.trialEndsAt && new Date(row.trialEndsAt) > now;
  const paidActive = !!row.tariffExpiresAt && new Date(row.tariffExpiresAt) > now;
  const hasPaidExpiry = !!row.tariffExpiresAt;

  if (row.tariffId === "business") {
    if (!hasPaidExpiry || paidActive) {
      return { key: "biz", label: "Biz", cls: "bg-violet-100 text-violet-700 ring-violet-200", title: "Тариф Business" };
    }
    return { key: "free", label: "Free", cls: "bg-slate-100 text-slate-600 ring-slate-200", title: "Тариф Business истёк — действует Free" };
  }

  if (row.tariffId === "pro") {
    if (paidActive) {
      return {
        key: "pro",
        label: "Pro",
        cls: "bg-emerald-100 text-emerald-700 ring-emerald-200",
        title: `Оплачен до ${new Date(row.tariffExpiresAt!).toLocaleDateString("ru-RU")}`,
      };
    }
    if (trialActive) {
      return {
        key: "pro_trial",
        label: "Pro (14 дней бесплатно)",
        cls: "bg-amber-100 text-amber-700 ring-amber-200",
        title: `Пробный период до ${new Date(row.trialEndsAt!).toLocaleDateString("ru-RU")}`,
      };
    }
    return {
      key: "free",
      label: "Free",
      cls: "bg-slate-100 text-slate-600 ring-slate-200",
      title: "Срок действия Pro истёк — действует Free",
    };
  }

  return { key: "free", label: "Free", cls: "bg-slate-100 text-slate-600 ring-slate-200", title: "Бесплатный тариф" };
}
export default function AdminDatabasePage() {
  const [data, setData] = useState<AdminUserInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Фильтры
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState("OWNER");
  const [filterOrg, setFilterOrg] = useState("");
  const [filterTariff, setFilterTariff] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  // Календарь выбора даты / диапазона
  const [showCal, setShowCal] = useState(false);
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [calStart, setCalStart] = useState<string | null>(null);
  const [calEnd, setCalEnd] = useState<string | null>(null);
  const [calHover, setCalHover] = useState<string | null>(null);
  const calWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showCal) return;
    const onDown = (e: MouseEvent) => {
      if (calWrapRef.current && !calWrapRef.current.contains(e.target as Node)) {
        setShowCal(false);
        setCalStart(null);
        setCalEnd(null);
        setCalHover(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showCal]);

  const openCalendar = () => {
    if (!showCal) {
      if (filterDateFrom) {
        const [y, m] = filterDateFrom.split("-").map(Number);
        setCalYear(y);
        setCalMonth(m - 1);
        setCalStart(filterDateFrom);
        setCalEnd(filterDateTo || filterDateFrom);
      } else {
        const now = new Date();
        setCalYear(now.getFullYear());
        setCalMonth(now.getMonth());
        setCalStart(null);
        setCalEnd(null);
      }
      setCalHover(null);
    }
    setShowCal((v) => !v);
  };

  const onPickDay = (dStr: string) => {
    // Если нет начала или уже выбран полный диапазон/день — начинаем новый выбор
    if (!calStart || calEnd) {
      setCalStart(dStr);
      setCalEnd(null);
      setCalHover(null);
      return;
    }
    // Был выбран только старт — выбираем конец диапазона
    if (dStr < calStart) {
      setCalEnd(calStart);
      setCalStart(dStr);
    } else {
      setCalEnd(dStr);
    }
    setCalHover(null);
  };

  const applyCalendar = () => {
    if (calStart) {
      const from = calStart;
      const to = calEnd || calStart;
      if (from <= to) {
        setFilterDateFrom(from);
        setFilterDateTo(to);
      } else {
        setFilterDateFrom(to);
        setFilterDateTo(from);
      }
    } else {
      setFilterDateFrom("");
      setFilterDateTo("");
    }
    setShowCal(false);
    setCalHover(null);
  };

  const clearDateFilter = () => {
    setFilterDateFrom("");
    setFilterDateTo("");
    setCalStart(null);
    setCalEnd(null);
    setCalHover(null);
  };

  // Выделение
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [emailLogsTarget, setEmailLogsTarget] = useState<AdminUserInfo | null>(null);

  // Период для счётчика новых пользователей
  const [periodMode, setPeriodMode] = useState<"today" | "yesterday" | "custom">("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const loadData = () => {
    setLoading(true);
    adminApi.getDatabase()
      .then(setData)
      .catch((e) => setError(e.response?.data?.error ?? "Ошибка загрузки"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const uniqueOrgs = useMemo(() => {
    const set = new Set(data.map((u) => u.orgName));
    return Array.from(set).sort();
  }, [data]);

  const filtered = useMemo(() => {
    return data.filter((row) => {
      if (search && !row.email.toLowerCase().includes(search.toLowerCase()) && !row.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterRole && row.role !== filterRole) return false;
      if (filterOrg && row.orgName !== filterOrg) return false;
      if (filterTariff && getTariffInfo(row).key !== filterTariff) return false;
      const regDate = toLocalDateStr(new Date(row.createdAt));
      if (filterDateFrom && regDate < filterDateFrom) return false;
      if (filterDateTo && regDate > filterDateTo) return false;
      return true;
    });
  }, [data, search, filterRole, filterOrg, filterTariff, filterDateFrom, filterDateTo]);

  const resetFilters = () => {
    setSearch("");
    setFilterRole("OWNER");
    setFilterOrg("");
    setFilterTariff("");
    setFilterDateFrom("");
    setFilterDateTo("");
    setCalStart(null);
    setCalEnd(null);
    setCalHover(null);
    setShowCal(false);
  };

  const hasFilters = !!(search || filterRole !== "OWNER" || filterOrg);

  const todayStr = toLocalDateStr(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = toLocalDateStr(yesterdayDate);

  const periodRange = useMemo(() => {
    if (periodMode === "today") return { from: todayStr, to: todayStr };
    if (periodMode === "yesterday") return { from: yesterdayStr, to: yesterdayStr };
    const from = customFrom || todayStr;
    const to = customTo || from;
    return from <= to ? { from, to } : { from: to, to: from };
  }, [periodMode, customFrom, customTo, todayStr, yesterdayStr]);

  const newUsersCount = useMemo(() => {
    return data.filter((u) => {
      if (u.role !== "OWNER") return false;
      const d = toLocalDateStr(new Date(u.createdAt));
      return d >= periodRange.from && d <= periodRange.to;
    }).length;
  }, [data, periodRange]);

  // ─── Логика выделения ───
  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((u) => u.id)));
    }
  };

  const onOpenEmailLogs = () => {
    if (selected.size !== 1) return;
    const id = Array.from(selected)[0];
    const user = data.find((u) => u.id === id) || null;
    if (user) setEmailLogsTarget(user);
  };

  const onDeleteSelected = async () => {
    if (selected.size === 0) return;
    const ok = await confirmDialog(
      `Удалить выбранных пользователей (${selected.size})?\n\nВНИМАНИЕ! Это удалит их профили, смены и привязки навсегда.`,
      { title: "Удаление из базы", variant: "danger", confirmLabel: "Удалить" }
    );
    if (!ok) return;

    setDeleting(true);
    try {
      await adminApi.deleteUsers(Array.from(selected));
      await alertDialog(`Успешно удалено: ${selected.size} профилей`, { variant: "success" });
      setSelected(new Set());
      loadData();
    } catch (e: any) {
      await alertDialog(e.response?.data?.error ?? "Ошибка удаления", { variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  if (loading && data.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50">
        <NavBar />
        <div className="flex items-center justify-center h-[80vh]">
          <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50">
        <NavBar />
        <div className="max-w-7xl mx-auto p-8 text-center text-red-600">{error}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <NavBar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        
        {/* Шапка */}
        <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-7 h-7 text-brand-600" /> База пользователей
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Всего в системе: <b>{data.length}</b> пользователей
            </p>
          </div>
        </div>

        {/* Счётчик новых пользователей */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-6 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center">
              <Users className="w-5 h-5 text-brand-600" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">Новых владельцев</div>
              <div className="text-2xl font-bold text-slate-900">{newUsersCount}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as "today" | "yesterday" | "custom")}
              className="!text-sm !w-auto"
            >
              <option value="today">Сегодня</option>
              <option value="yesterday">Вчера</option>
              <option value="custom">Промежуток</option>
            </select>
            {periodMode === "custom" && (
              <>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="!text-sm !w-auto"
                />
                <span className="text-slate-400 text-xs">—</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="!text-sm !w-auto"
                />
              </>
            )}
          </div>
        </div>

        {/* Фильтры */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
            <Filter className="w-4 h-4 text-brand-600" /> Фильтры
          </div>
          
          <div className="flex flex-wrap gap-3 items-end">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по ФИО или email..."
                className="!pl-9 !text-sm w-full"
              />
            </div>

            <select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} className="!text-sm !w-auto">
              <option value="">Все роли</option>
              <option value="OWNER">Владельцы</option>
              <option value="MANAGER">Менеджеры</option>
              <option value="EMPLOYEE">Сотрудники</option>
            </select>

            <select value={filterOrg} onChange={(e) => setFilterOrg(e.target.value)} className="!text-sm !w-auto">
              <option value="">Все организации</option>
              {uniqueOrgs.map(o => <option key={o} value={o}>{o}</option>)}
            </select>

            <select value={filterTariff} onChange={(e) => setFilterTariff(e.target.value)} className="!text-sm !w-auto">
              <option value="">Все тарифы</option>
              <option value="free">Free</option>
              <option value="pro_trial">Pro (триал)</option>
              <option value="pro">Pro</option>
              <option value="biz">Biz</option>
            </select>

            <div className="relative" ref={calWrapRef}>
              <button
                type="button"
                onClick={openCalendar}
                className="inline-flex items-center gap-2 h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
              >
                <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="whitespace-nowrap">
                  {filterDateFrom && filterDateTo
                    ? filterDateFrom === filterDateTo
                      ? formatRuShort(filterDateFrom)
                      : `${formatRuShort(filterDateFrom)} — ${formatRuShort(filterDateTo)}`
                    : "Дата рег."}
                </span>
                {(filterDateFrom || filterDateTo) && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => { e.stopPropagation(); clearDateFilter(); }}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); clearDateFilter(); } }}
                    className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
                    title="Очистить дату"
                  >
                    <X className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>

              {showCal && (
                <div className="absolute left-0 top-full mt-2 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 w-[280px] animate-fade-in">
                  {/* Шапка календаря */}
                  <div className="flex items-center justify-between mb-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 0) { setCalMonth(11); setCalYear((y) => y - 1); }
                        else setCalMonth((m) => m - 1);
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="text-sm font-semibold text-slate-900">
                      {MONTHS_RU_CAL[calMonth]} {calYear}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (calMonth === 11) { setCalMonth(0); setCalYear((y) => y + 1); }
                        else setCalMonth((m) => m + 1);
                      }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Дни недели */}
                  <div className="grid grid-cols-7 gap-1 mb-1">
                    {WEEKDAYS_RU_CAL.map((w) => (
                      <div key={w} className="text-[10px] font-semibold text-slate-400 text-center py-1">
                        {w}
                      </div>
                    ))}
                  </div>

                  {/* Сетка дней */}
                  <div className="grid grid-cols-7 gap-1">
                    {(() => {
                      const cells = buildCalendarCells(calYear, calMonth);
                      const effEnd = calEnd ?? (calHover ?? calStart);
                      const activeFrom = calStart && effEnd ? (calStart <= effEnd ? calStart : effEnd) : null;
                      const activeTo = calStart && effEnd ? (calStart <= effEnd ? effEnd : calStart) : null;
                      return cells.map((c) => {
                        const isEndpoint = c.dateStr === activeFrom || c.dateStr === activeTo;
                        const isInRange = !!(activeFrom && activeTo && c.dateStr > activeFrom && c.dateStr < activeTo);
                        const isToday = c.dateStr === todayStr;

                        let cls = "h-8 rounded-lg text-xs font-medium transition-colors flex items-center justify-center cursor-pointer ";
                        if (!c.inMonth) cls += "text-slate-300 ";
                        else if (isEndpoint) cls += "bg-brand-600 text-white shadow-sm ";
                        else if (isInRange) cls += "bg-brand-100 text-brand-800 ";
                        else cls += "text-slate-700 hover:bg-slate-100 ";

                        if (isToday && !isEndpoint) cls += " ring-1 ring-inset ring-brand-400 ";

                        return (
                          <button
                            key={c.dateStr}
                            type="button"
                            onClick={() => onPickDay(c.dateStr)}
                            onMouseEnter={() => { if (calStart && !calEnd) setCalHover(c.dateStr); }}
                            className={cls}
                          >
                            {c.dayNum}
                          </button>
                        );
                      });
                    })()}
                  </div>

                  {/* Подсказка и кнопки */}
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 leading-tight">
                      {calStart && !calEnd ? "Выберите конец диапазона" : "Выберите день или диапазон"}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const today = toLocalDateStr(new Date());
                          setCalStart(today);
                          setCalEnd(today);
                          setCalHover(null);
                        }}
                        className="text-[11px] font-medium text-slate-500 hover:bg-slate-100 px-2 py-1 rounded-lg"
                      >
                        Сегодня
                      </button>
                      <button
                        type="button"
                        onClick={() => { clearDateFilter(); setShowCal(false); }}
                        className="text-[11px] font-medium text-slate-500 hover:bg-slate-100 px-2 py-1 rounded-lg"
                      >
                        Очистить
                      </button>
                      <button
                        type="button"
                        onClick={applyCalendar}
                        className="text-[11px] font-semibold bg-brand-600 text-white hover:bg-brand-700 px-2.5 py-1 rounded-lg"
                      >
                        Ок
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {hasFilters && (
            <div className="flex justify-end mt-2">
              <button onClick={resetFilters} className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 bg-slate-100 hover:bg-slate-200 rounded-lg px-3 py-1.5 transition-colors">
                <X className="w-3.5 h-3.5" /> Сбросить фильтры
              </button>
            </div>
          )}
        </div>

        {/* Плашка действий при выделении */}
        {selected.size > 0 && (
          <div className="bg-brand-50 border border-brand-200 rounded-2xl p-3 mb-4 flex items-center justify-between shadow-sm animate-fade-in">
            <div className="text-sm font-medium text-brand-900">
              Выбрано профилей: <b>{selected.size}</b>
            </div>
            <div className="flex items-center gap-2">
              {selected.size === 1 && (
                <button
                  onClick={onOpenEmailLogs}
                  className="inline-flex items-center gap-2 bg-white border border-brand-300 text-brand-700 px-4 py-2 rounded-xl hover:bg-brand-50 text-sm font-medium transition-colors shadow-sm"
                >
                  <Mail className="w-4 h-4" /> Логи писем
                </button>
              )}
              <button
                onClick={onDeleteSelected}
                disabled={deleting}
                className="inline-flex items-center gap-2 bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 disabled:opacity-50 text-sm font-medium transition-colors shadow-sm"
              >
                <Trash2 className="w-4 h-4" /> {deleting ? "Удаление..." : "Удалить выбранных"}
              </button>
            </div>
          </div>
        )}

        {/* Таблица */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && selected.size === filtered.length}
                      onChange={toggleSelectAll}
                      className="!w-4 !h-4 !p-0 cursor-pointer accent-brand-600"
                    />
                  </th>
                  <th className="px-4 py-3">Сотрудник</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Роль</th>
                  <th className="px-4 py-3">Организация</th>
                  <th className="px-4 py-3">Тариф</th>
                  <th className="px-4 py-3">Дата рег.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                      Нет пользователей по выбранным фильтрам
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => {
                    const isSelected = selected.has(row.id);
                    return (
                      <tr key={row.id} className={`hover:bg-slate-50/60 transition-colors ${isSelected ? "bg-brand-50/20" : ""}`}>
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(row.id)}
                            className="!w-4 !h-4 !p-0 cursor-pointer accent-brand-600"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{row.name}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.email}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ring-1 ${ROLE_COLORS[row.role]}`}>
                            {row.role === "OWNER" ? <Shield className="w-3 h-3" /> : <User className="w-3 h-3" />}
                            {ROLE_LABELS[row.role]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-medium">{row.orgName}</td>
                        <td className="px-4 py-3">
                          {(() => {
                            const t = getTariffInfo(row);
                            return (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ring-1 ${t.cls}`}
                                title={t.title}
                              >
                                {t.label}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-xs">
                          {new Date(row.createdAt).toLocaleDateString("ru-RU")}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

      </main>

      {emailLogsTarget && (
        <EmailLogsModal
          user={emailLogsTarget}
          onClose={() => setEmailLogsTarget(null)}
        />
      )}
    </div>
  );
}
