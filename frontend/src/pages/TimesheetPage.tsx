import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronLeft, ChevronRight, Download, Loader2, CalendarDays, AlertTriangle, Sparkles, Mail, X
} from "lucide-react";
import { api } from "../api/client";
import { timesheetApi, type TimesheetResponse, type TimesheetCellStatus } from "../api/timesheet";
import { exportApi } from "../api/export";
import NavBar from "../components/NavBar";
import { confirmDialog } from "../store/dialogs";
import { useOrganization } from "../store/organization";
import { useDragScroll } from "../hooks/useDragScroll";
import { trackEvent, trackOnce } from "../lib/metrika";

const MONTHS_RU = [
  "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
];
const WEEKDAYS_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

const STATUS_META: Record<Exclude<TimesheetCellStatus, null>, { label: string; bg: string; text: string; title: string }> = {
  YA: { label: "Я",   bg: "bg-emerald-100", text: "text-emerald-800", title: "Явка (отображаются часы)" },
  V:  { label: "В",   bg: "bg-slate-100",   text: "text-slate-500",   title: "Выходной" },
  VV: { label: "ВВ",  bg: "bg-slate-100",   text: "text-slate-500",   title: "Выходной (оклад)" },
  B:  { label: "Б",   bg: "bg-transparent", text: "text-blue-800",    title: "Больничный" },
  OT: { label: "ОТ",  bg: "bg-transparent", text: "text-amber-800",   title: "Отпуск" },
  NN: { label: "НН",  bg: "bg-yellow-100",  text: "text-yellow-800",  title: "Неявка (неизвестная причина)" },
  PR: { label: "ПР",  bg: "bg-rose-100",    text: "text-rose-800",    title: "Прогул" },
};

const fmtMoney = (n: number) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";

// Фиксированные ширины для правых sticky-столбцов
const LEFT_COL_W = 160;
const COL_HOURS_W = 56;
const COL_GROSS_W = 96;
const COL_NET_W = 84;

// ─── НАСТРОЙКИ ЦВЕТОВ ТАБЕЛЯ (можно менять здесь) ───
const TS_COLORS = {
  weekendDarkenFactor: 0.95, // Коэффициент затемнения выходных (0.92 = на 8% темнее)
  colBgPlan: "#eff5fd",      // Легкий фон колонки для плана (голубой)
  colBgFact: "#dcffe7",      // Легкий фон колонки для факта (зеленый)
  numBgPlan: "#c8ddf8",      // Фон квадратика с цифрой плана
  numBgFact: "#90daaa",      // Фон квадратика с цифрой факта
  numTextPlan: "#1e40af",    // Текст цифры плана
  numTextFact: "#166534",
  lightBgBorder: "#aebdcf", // Цвет линий между ячейками с легким фоном

  // Больничный (Б)
  sickCellBg: "#fff3ee", // Фон ячейки
  sickBadgeBg: "transparent", // Фон квадратика
  sickText: "#1e40af",       // Цвет текста (синий)

  // Отпуск (ОТ)
  vacationCellBg: "#fff3ee", // Фон ячейки
  vacationBadgeBg: "transparent", // Фон квадратика
  vacationText: "#92400e",       // Цвет текста (оранжевый)

  // Прогул (ПР)
  absenceCellBg: "#ffe4e6",   // Фон ячейки (розовый)
  absenceBadgeBg: "#e7a6aa",  // Фон квадратика
  absenceText: "#9f1239",     // Цвет текста (красный)

  // Неявка (НН)
  unknownCellBg: "#fef9c3",   // Фон ячейки (желтый)
  unknownBadgeBg: "#fef9c3",  // Фон квадратика
  unknownText: "#854d0e",     // Цвет текста (темно-желтый)
};

// Функция для затемнения HEX-цвета (умножение RGB на коэффициент)
function darkenColor(hex: string, factor: number) {
  if (!hex || !hex.startsWith("#")) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const nr = Math.round(r * factor);
  const ng = Math.round(g * factor);
  const nb = Math.round(b * factor);
  return `#${nr.toString(16).padStart(2, "0")}${ng.toString(16).padStart(2, "0")}${nb.toString(16).padStart(2, "0")}`;
}


export default function TimesheetPage() {
  const navigate = useNavigate();
  const org = useOrganization((s) => s.org);
  const isTrial = org?.trialEndsAt && new Date(org.trialEndsAt) > new Date();
  const isPaid = org?.tariffExpiresAt && new Date(org.tariffExpiresAt) > new Date();
  const effectiveTariff = isTrial ? "pro" : (isPaid ? org?.tariffId : "free");
  const isFree = effectiveTariff === "free";
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const isPastMonth = year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth());
  const [data, setData] = useState<TimesheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState("");

  // Стейты для панели гостя (привязка почты)
  const isGuestMode = typeof window !== "undefined" ? localStorage.getItem("isGuest") === "true" : false;
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailMode, setEmailMode] = useState<"input" | "login">("input");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const isSubmittingRef = useRef(false);

  const dragScroll = useDragScroll<HTMLDivElement>();

  useEffect(() => {
    setLoading(true);
    timesheetApi.get(year, month)
      .then(setData)
      .catch((e) => alert(e.response?.data?.error ?? "Ошибка загрузки"))
      .finally(() => setLoading(false));
  }, [year, month]);

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); };
  const goToday = () => { setYear(today.getFullYear()); setMonth(today.getMonth()); };

  const doExport = async (): Promise<boolean> => {
    setExporting(true);
    try {
      await exportApi.downloadTimesheet(year, month);
      trackEvent("timesheet_export_success");
      return true;
    } catch (e: any) {
      console.error("Ошибка экспорта после авторизации:", e);
      if (e.response?.status === 402 || e.response?.status === 403) {
        alert("Скачивание табеля доступно на тарифе Pro.");
      }
      return false;
    } finally {
      setExporting(false);
    }
  };

  const onExport = async () => {
    setExporting(true);
    try { 
      await exportApi.downloadTimesheet(year, month); 
      trackEvent("timesheet_export_success");
    }
    catch (e: any) { alert(e.message ?? "Ошибка экспорта"); }
    finally { setExporting(false); }
  };

  const handleAttachEmail = async () => {
    if (authBusy || isSubmittingRef.current) return;
    if (emailMode === "login") return; // Блокируем спам запросами в режиме входа
    if (!guestEmail.includes("@")) {
      setEmailError(true);
      return;
    }
    trackEvent("timesheet_save_click");
    isSubmittingRef.current = true;
    setAuthBusy(true);
    
    if (isGuestMode) {
      try {
        // Достаем данные гостя из localStorage
        const dbStr = localStorage.getItem("guest_db");
        const db = dbStr ? JSON.parse(dbStr) : { users: [], weeks: [] };
        
        const employees = (db.users || []).map((u: any) => ({
          name: u.name,
          position: u.position || "",
          rate: Number(u.hourlyRate) || 300,
          color: u.color || "#3B82F6",
          startTime: "09:00",
          endTime: "18:00",
          cycle: "2/2"
        }));
        
        const startDate = db.weeks && db.weeks.length > 0 ? db.weeks[0].weekStartDate : new Date().toISOString().slice(0, 10);
        
        const guestData = {
          startDate,
          employees: employees.length > 0 ? employees : [{ name: "Сотрудник 1", startTime: "09:00", endTime: "18:00", cycle: "2/2" }]
        };

        // Отправляем на реальный эндпоинт регистрации
        const res: any = await api.post("/auth/quick-register", {
          email: guestEmail.trim().toLowerCase(),
          name: "Владелец",
          guestData,
        });
        
        const data = res?.data ?? res;
        const tk = data?.token;
        
        if (!tk) {
          setEmailError(true);
          return;
        }
        
        // Сохраняем токен и чистим гостевые флаги
        localStorage.setItem("token", tk);
        localStorage.setItem("user", JSON.stringify(data.user));
        localStorage.removeItem("isGuest");
        localStorage.removeItem("guestEmailAttached");
        localStorage.removeItem("guest_db");
        localStorage.removeItem("guest_workspace");
        localStorage.removeItem("activeLocationId");
        
        // Теперь, когда есть токен, скачиваем табель
        const ok = await doExport();
        
        // Перекидываем в реальный личный кабинет, только если файл скачался
        if (ok) {
          window.location.href = "/dashboard";
        }
        return;
      } catch (e: any) {
        const err = e.response?.data?.error ?? "";
        if (e.response?.status === 409 || String(err).includes("занят") || String(err).includes("зарегистрирован")) {
          setEmailMode("login");
        } else {
          setEmailError(true);
          alert(err || "Ошибка регистрации");
        }
        return;
      } finally {
        isSubmittingRef.current = false; // <-- ФИКС: сбрасываем блокировку
        setAuthBusy(false);
      }
    }

    try {
      const res: any = await api.post("/auth/update-email", { email: guestEmail });
      const body = res?.data ?? res;
      const status = res?.status ?? res?.response?.status;
      if (body?.error) {
        if (status === 409 || String(body.error).includes("занят")) {
          setEmailError(false);
          setEmailMode("login");
        } else {
          setEmailError(true);
          alert(body.error);
        }
        return;
      }
      localStorage.setItem("guestEmailAttached", "true");
      setShowExportPanel(false);
      window.dispatchEvent(new Event("guest-email-attached"));
      const ok = await doExport();
      if (ok) {
        setTimeout(() => { window.location.href = "/"; }, 500);
      }
    } catch (e: any) {
      const err = e.response?.data?.error ?? e.response?.data?.message ?? "";
      if (e.response?.status === 409 || String(err).includes("занят")) {
        setEmailError(false);
        setEmailMode("login");
        return;
      }
      setEmailError(true);
      alert(err || "Ошибка привязки почты");
    } finally {
      isSubmittingRef.current = false;
      setAuthBusy(false);
    }
  };

  const handleLogin = async () => {
    if (isSubmittingRef.current || authBusy) return;
    
    trackOnce("timesheet_login_click");
    isSubmittingRef.current = true;
    setAuthBusy(true);
    try {
      const res: any = await api.post("/auth/login", {
        email: guestEmail.trim().toLowerCase(),
        password: loginPassword.trim(),
      });
      const data = res?.data ?? res;
      const tk = data?.token ?? data?.accessToken;
      
      if (!tk || data?.error) {
        setLoginError(true);
        return;
      }
      
      localStorage.setItem("guestEmailAttached", "true");
      localStorage.setItem("isGuest", "false");
      localStorage.setItem("token", tk);
      if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));
      localStorage.removeItem("activeLocationId");
      localStorage.removeItem("logged_out");

      setShowExportPanel(false);
      
      const ok = await doExport();
      if (ok) {
        setTimeout(() => { window.location.href = "/"; }, 800);
      }
    } catch (e: any) {
      const err = e.response?.data?.error ?? e.response?.data?.message ?? "";
      if (e.response?.status === 401 || String(err).includes("Неверный")) {
        setLoginError(true);
      } else {
        alert(err || "Ошибка входа");
      }
    } finally {
      isSubmittingRef.current = false;
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async () => {
    setResetting(true);
    try {
      const base = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";
      const res = await fetch(`${base}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: guestEmail.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => null);
      if (data?.mailSent === false) {
        alert("Не удалось отправить письмо.");
        return;
      }
      setSentNote(true);
      setLoginPassword("");
      setLoginError(false);
    } catch (e: any) {
      alert("Ошибка отправки пароля: " + (e?.message ?? e));
    } finally {
      setResetting(false);
    }
  };

  const handleExportClick = async () => {
    if (exporting || isSubmittingRef.current) return;

    // Если это гость, показываем панель
    if (isGuestMode && localStorage.getItem("guestEmailAttached") !== "true") {
      if (!showExportPanel) {
        trackOnce("timesheet_export_click");
      }
      setShowExportPanel((prev) => !prev);
      return;
    }
    
    trackOnce("timesheet_export_click");
    
    if (isFree) {
      const ok = await confirmDialog(
        "Скачивание табеля в Excel доступно только на Pro. Разблокировать все функции на 14 дней?",
        { title: "Доступно только для Pro", confirmLabel: "Разблокировать" }
      );
      if (ok) {
        navigate("/wallet?trial=true");
      }
      return;
    }
    onExport();
  };

  const filteredUsers = data?.users?.filter((u) =>
    !search.trim() || u.name.toLowerCase().includes(search.toLowerCase().trim())
  ) ?? [];

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />
      <main className="max-w-7xl mx-auto px-2 sm:px-4 py-6">
        <div className="mb-4 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Табель</h1>
            <p className="text-sm text-slate-500 mt-1">Электронный табель за месяц</p>
          </div>
          <div className="relative">
            <button onClick={handleExportClick} disabled={exporting || !data}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm transition-all bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50">
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {exporting ? "Скачивание..." : "Скачать Excel"}
            </button>

            {/* Панель гостя (выпадает прямо под кнопкой) */}
            {showExportPanel && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200 shadow-xl rounded-xl p-4 z-50 animate-fade-in text-left">
                <button onClick={() => setShowExportPanel(false)} className="absolute top-3 right-3 text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
                <h3 className="font-semibold text-slate-900 mb-1">Сохранить данные</h3>
                <p className="text-xs text-slate-500 mb-3">Укажите почту, чтобы сохранить табель и скачать Excel.</p>

                {emailMode === "login" && (
                  <div className="mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-xs text-amber-900 mb-2">Эта почта уже зарегистрирована. Введите пароль.</p>
                    {sentNote && <p className="text-xs text-emerald-700 mb-2">Пароль выслан на почту.</p>}
                    {loginError && (
                      <p className="text-xs text-rose-600 mb-2">
                        Пароль неверный.{" "}
                        <button type="button" onClick={handleResetPassword} disabled={resetting} className="underline font-semibold">
                          {resetting ? "Отправляем..." : "Восстановить"}
                        </button>
                      </p>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => { setLoginPassword(e.target.value); setLoginError(false); }}
                        placeholder="Пароль"
                        className="!py-1.5 !px-3 !text-sm !w-full"
                      />
                      <button onClick={handleLogin} disabled={authBusy} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50 flex items-center justify-center gap-1">
                        {authBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                        {authBusy ? "..." : "Войти"}
                      </button>
                    </div>
                  </div>
                )}

                {emailMode === "input" && (
                  <div>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => { setGuestEmail(e.target.value); setEmailError(false); }}
                        placeholder="Ваша почта"
                        className={`!py-1.5 !px-3 !text-sm !w-full ${emailError ? "!border-red-500" : ""}`}
                      />
                      <button onClick={handleAttachEmail} disabled={authBusy} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-medium hover:bg-brand-700 disabled:opacity-50 flex items-center justify-center gap-1">
                        {authBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                        {authBusy ? "..." : "Сохранить"}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-2 leading-tight">Создадим аккаунт и пришлём пароль на почту</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {data && !data.timeTrackingOn && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 mb-4 flex items-start gap-2 text-xs text-blue-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              Учёт рабочего времени <b>выключен</b>. Явки проставляются из данных дисциплины
              (по умолчанию — «Я», если смена прошла; «НН»/«ПР» — если отмечено в дисциплине).
            </div>
          </div>
        )}

        {/* Навигация */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 mb-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="font-semibold text-slate-900 min-w-[180px] text-center">
              {MONTHS_RU[month]} {year}
            </div>
            <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-slate-100 text-slate-600">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={goToday} className="ml-2 text-xs px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium">
              Текущий месяц
            </button>
          </div>
          <div className="relative">
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по имени..." className="!w-56 !text-sm" />
          </div>
          {data && (
            <>
            <div className="flex gap-4 text-sm">
              <div><span className="text-slate-500">Явок:</span> <b className="text-slate-900">{data.totals?.attendance || 0}</b></div>
              <div>
                <span className="text-slate-500">Часов:</span>{" "}
                <b className="text-slate-900">
                  {isPastMonth
                    ? (data.totals?.hoursFact || 0) + (data.totals?.hoursPlan || 0)
                    : data.totals?.hoursFact || 0}
                </b>{" "}
                {!isPastMonth && (
                  <span className="text-sky-600 text-xs">· план {data.totals?.hoursPlan || 0}</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">Начислено:</span>{" "}
                <b className="text-slate-900">
                  {fmtMoney(
                    isPastMonth
                      ? (data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0)
                      : data.totals?.grossFact || 0
                  )}
                </b>{" "}
                {!isPastMonth && (
                  <span className="text-sky-600 text-xs">· план {fmtMoney(data.totals?.grossPlan || 0)}</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">НДФЛ {data.taxRate}%:</span>{" "}
                <b className="text-rose-600">
                  {fmtMoney(
                    isPastMonth
                      ? Math.round(((data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0)) * ((data.taxRate || 13) / 100))
                      : data.totals?.tax || 0
                  )}
                </b>
              </div>
              <div>
                <span className="text-slate-500">К выплате:</span>{" "}
                <b className="text-emerald-600">
                  {fmtMoney(
                    isPastMonth
                      ? ((data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0)) - Math.round(((data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0)) * ((data.taxRate || 13) / 100))
                      : data.totals?.netFact || 0
                  )}
                </b>
              </div>
            </div>
            <div className="w-full text-right text-[10px] text-slate-400 mt-1">План — по опубликованному расписанию до конца месяца. Факт обновляется по отметкам явки.</div>
            </>
          )}
        </div>

        {loading && <p className="text-slate-500 text-sm">Загрузка...</p>}

        {data && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* 👇 drag-scroll обёртка с ограничением высоты */}
            <div
              ref={dragScroll.ref}
              onMouseDown={dragScroll.onMouseDown}
              onMouseLeave={dragScroll.onMouseLeave}
              onMouseUp={dragScroll.onMouseUp}
              onMouseMove={dragScroll.onMouseMove}
              className="overflow-auto max-h-[55vh]"
              style={dragScroll.style}
            >
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-20">
                  <tr className="bg-slate-100">
                    {/* Левый sticky столбец */}
                    <th
                      className="sticky left-0 top-0 z-40 bg-slate-100 border-r border-b border-slate-300 px-2 py-2 text-left font-semibold text-slate-900"
                      style={{ width: LEFT_COL_W, minWidth: LEFT_COL_W, maxWidth: LEFT_COL_W }}
                    >
                      Сотрудник
                    </th>

                    {/* Дни */}
                    {Array.from({ length: data.daysInMonth || 30 }, (_, i) => i + 1).map((d) => {
                      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                      const dow = new Date(dateStr + "T00:00:00Z").getUTCDay();
                      const isWeekend = dow === 0 || dow === 6;
                      return (
                        <th key={d}
                          className={`border-r border-b border-slate-300 px-0.5 py-1.5 text-center min-w-[40px] ${
                            isWeekend ? "bg-slate-200 text-rose-600" : "text-slate-700"
                          }`}>
                          <div className="text-[9px] font-normal opacity-70">{WEEKDAYS_SHORT[dow]}</div>
                          <div className="text-xs font-bold">{d}</div>
                        </th>
                      );
                    })}

                    {/* Правые sticky столбцы */}
                    <th
                      className="sticky bg-slate-100 border-l-2 border-b border-slate-300 px-1 py-2 text-center font-bold text-slate-900 text-xs whitespace-nowrap"
                      style={{
                        right: COL_GROSS_W + COL_NET_W,
                        width: COL_HOURS_W,
                        minWidth: COL_HOURS_W,
                        maxWidth: COL_HOURS_W,
                      }}
                    >
                      Часы
                    </th>
                    <th
                      className="sticky bg-slate-100 border-b border-slate-300 px-1 py-2 text-center font-bold text-slate-900 text-xs whitespace-nowrap"
                      style={{
                        right: COL_NET_W,
                        width: COL_GROSS_W,
                        minWidth: COL_GROSS_W,
                        maxWidth: COL_GROSS_W,
                      }}
                    >
                      Начислено
                    </th>
                    <th
                      className="sticky bg-slate-100 border-b border-slate-300 px-1 py-2 text-center font-bold text-slate-900 text-xs whitespace-nowrap"
                      style={{
                        right: 0,
                        width: COL_NET_W,
                        minWidth: COL_NET_W,
                        maxWidth: COL_NET_W,
                      }}
                    >
                      К выплате
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      {/* Левый sticky столбец */}
                      <td
                        className="sticky left-0 z-10 bg-white border-r border-b border-slate-200 px-2 py-1.5 align-top"
                        style={{ width: LEFT_COL_W, minWidth: LEFT_COL_W, maxWidth: LEFT_COL_W }}
                      >
                        <div className="font-medium text-slate-900 text-xs truncate" title={u.name}>
                          {u.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {u.position || "—"} · {u.paymentType === "HOURLY" ? "почас" : "оклад"}
                          {u.employmentType === "GPH" && " · ГПХ"}
                        </div>
                      </td>

                      {/* Дни */}
                      {u.days.map((day) => {
                        const s = day.cell.status;
                        const meta = s ? STATUS_META[s] : null;
                        const isWeekendStatus = s === "V" || s === "VV";
                        const isFact = isPastMonth || !day.isFuture; // Факт только для прошедших дней
                        
                        // Базовые цвета
                        let bg = isFact 
                          ? TS_COLORS.colBgFact 
                          : (day.cell.plannedHours || isWeekendStatus ? TS_COLORS.colBgPlan : "transparent");
                        let badgeBg = isWeekendStatus ? "transparent" : (isFact ? TS_COLORS.numBgFact : TS_COLORS.numBgPlan);
                        let textColor = isWeekendStatus ? "#64748b" : (isFact ? TS_COLORS.numTextFact : TS_COLORS.numTextPlan);

                        // Переопределяем цвета для Б, ОТ, ПР, НН
                        if (s === "B") { bg = TS_COLORS.sickCellBg; badgeBg = TS_COLORS.sickBadgeBg; textColor = TS_COLORS.sickText; }
                        if (s === "OT") { bg = TS_COLORS.vacationCellBg; badgeBg = TS_COLORS.vacationBadgeBg; textColor = TS_COLORS.vacationText; }
                        if (s === "PR") { bg = TS_COLORS.absenceCellBg; badgeBg = TS_COLORS.absenceBadgeBg; textColor = TS_COLORS.absenceText; }
                        if (s === "NN") { bg = TS_COLORS.unknownCellBg; badgeBg = TS_COLORS.unknownBadgeBg; textColor = TS_COLORS.unknownText; }

                        if (day.isWeekend && s !== "B" && s !== "OT" && s !== "PR" && s !== "NN") {
                          bg = darkenColor(bg, TS_COLORS.weekendDarkenFactor);
                        }
                        
                        return (
                          <td key={day.date}
                          className={`border-r border-b p-0.5 text-center`}
                          style={{ 
                            backgroundColor: bg,
                            borderColor: bg !== "transparent" ? TS_COLORS.lightBgBorder : "#e2e8f0"
                          }}>
                            {meta ? (
                              <div
                                className={`inline-flex items-center justify-center w-8 h-8 rounded text-[11px] font-bold`}
                                style={{
                                  backgroundColor: badgeBg,
                                  color: textColor,
                                }}
                                title={`${meta.title}${day.cell.hours ? ` · ${day.cell.hours} ч` : ""}${day.cell.templateName ? ` · ${day.cell.templateName}` : ""}`}>
                                {day.cell.hours !== undefined && day.cell.hours > 0 ? day.cell.hours : meta.label}
                              </div>
                            ) : day.isFuture && day.cell.plannedHours !== undefined && day.cell.plannedHours > 0 ? (
                          <div
                            className={`inline-flex items-center justify-center w-8 h-8 rounded text-[11px] font-semibold`}
                            style={{
                              backgroundColor: isFact ? TS_COLORS.numBgFact : TS_COLORS.numBgPlan,
                              color: isFact ? TS_COLORS.numTextFact : TS_COLORS.numTextPlan,
                            }}
                            title={`${isFact ? "Факт" : "План"}: ${day.cell.plannedHours} ч · ${day.cell.templateName ?? ""}`}>
                            {day.cell.plannedHours}
                          </div>
                        ) : day.cell.templateName ? (
                              <div className="text-[9px] text-slate-400 truncate max-w-[36px]" title={day.cell.templateName}>
                                {day.cell.templateName.slice(0, 4)}
                              </div>
                            ) : (
                              <span className="text-slate-300 text-xs">—</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Правые sticky столбцы — bg-white (непрозрачные) */}
                      <td
                        className="sticky bg-white border-l-2 border-b border-slate-200 px-1.5 py-1.5 text-center text-xs"
                        style={{
                          right: COL_GROSS_W + COL_NET_W,
                          width: COL_HOURS_W,
                          minWidth: COL_HOURS_W,
                          maxWidth: COL_HOURS_W,
                        }}
                      >
                        <div className="font-bold text-slate-900">
                          {isPastMonth ? u.totalHoursFact + u.totalHoursPlan : u.totalHoursFact}
                        </div>
                        {!isPastMonth && u.totalHoursPlan > 0 && (
                          <div className="text-[10px] text-sky-600 font-medium" title={`План: +${u.totalHoursPlan} ч`}>+{u.totalHoursPlan}</div>
                        )}
                      </td>
                      <td
                        className="sticky bg-white border-b border-slate-200 px-2 py-1.5 text-right text-xs whitespace-nowrap"
                        style={{
                          right: COL_NET_W,
                          width: COL_GROSS_W,
                          minWidth: COL_GROSS_W,
                          maxWidth: COL_GROSS_W,
                        }}
                      >
                        <div className="font-semibold text-slate-700">
                          {fmtMoney(isPastMonth ? u.totalPayGrossFact + u.totalPayGrossPlan : u.totalPayGrossFact)}
                        </div>
                        {!isPastMonth && u.totalPayGrossPlan > 0 && (
                          <div className="text-[10px] text-sky-600 font-medium" title="План (по расписанию)">+{fmtMoney(u.totalPayGrossPlan)}</div>
                        )}
                      </td>
                      <td
                        className="sticky bg-white border-b border-slate-200 px-2 py-1.5 text-right font-bold text-emerald-600 text-xs whitespace-nowrap"
                        style={{
                          right: 0,
                          width: COL_NET_W,
                          minWidth: COL_NET_W,
                          maxWidth: COL_NET_W,
                        }}
                      >
                        {fmtMoney(
                          isPastMonth
                            ? Math.round((u.totalPayGrossFact + u.totalPayGrossPlan) * (1 - (data.taxRate || 13) / 100))
                            : u.totalPayNetFact
                        )}
                      </td>
                    </tr>
                  ))}

                  {/* Итоговая строка */}
                  <tr className="bg-slate-100 font-bold">
                    <td
                      className="sticky left-0 z-10 bg-slate-100 border-r border-slate-300 px-2 py-2 text-slate-900 text-xs"
                      style={{ width: LEFT_COL_W, minWidth: LEFT_COL_W, maxWidth: LEFT_COL_W }}
                    >
                      ИТОГО · {filteredUsers.length}
                    </td>
                    <td
                      colSpan={data.daysInMonth || 30}
                      className="border-r border-slate-300 px-2 py-2 text-right pr-4 text-slate-500 text-[10px] font-normal"
                    >
                      Явок: {data.totals?.attendance || 0} · НДФЛ {data.taxRate}%: {fmtMoney(data.totals?.tax || 0)}
                    </td>
                    <td
                      className="sticky bg-slate-100 border-l-2 border-slate-300 px-1 py-2 text-center text-slate-900 text-xs"
                      style={{
                        right: COL_GROSS_W + COL_NET_W,
                        width: COL_HOURS_W,
                        minWidth: COL_HOURS_W,
                        maxWidth: COL_HOURS_W,
                      }}
                    >
                      <div className="font-bold">
                        {isPastMonth ? (data.totals?.hoursFact || 0) + (data.totals?.hoursPlan || 0) : data.totals?.hoursFact || 0}
                      </div>
                      {!isPastMonth && data.totals?.hoursPlan > 0 && (
                        <div className="text-[10px] text-sky-600 font-medium" title={`План: +${data.totals.hoursPlan} ч`}>+{data.totals.hoursPlan}</div>
                      )}
                    </td>
                    <td
                      className="sticky bg-slate-100 border-slate-300 px-1 py-2 text-right text-slate-900 text-xs whitespace-nowrap"
                      style={{
                        right: COL_NET_W,
                        width: COL_GROSS_W,
                        minWidth: COL_GROSS_W,
                        maxWidth: COL_GROSS_W,
                      }}
                    >
                      <div className="font-semibold">
                        {fmtMoney(isPastMonth ? (data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0) : data.totals?.grossFact || 0)}
                      </div>
                      {!isPastMonth && data.totals?.grossPlan > 0 && (
                        <div className="text-[10px] text-sky-600 font-medium" title="План (по расписанию)">+{fmtMoney(data.totals.grossPlan)}</div>
                      )}
                    </td>
                    <td
                      className="sticky bg-slate-100 border-slate-300 px-1 py-2 text-right text-emerald-700 text-xs whitespace-nowrap"
                      style={{
                        right: 0,
                        width: COL_NET_W,
                        minWidth: COL_NET_W,
                        maxWidth: COL_NET_W,
                      }}
                    >
                      {fmtMoney(
                        isPastMonth
                          ? Math.round(((data.totals?.grossFact || 0) + (data.totals?.grossPlan || 0)) * (1 - (data.taxRate || 13) / 100))
                          : data.totals?.netFact || 0
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Легенда */}
        <div className="mt-4 flex items-center gap-3 text-xs text-slate-600 flex-wrap">
          <span className="font-semibold text-slate-700">Обозначения:</span>
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded bg-sky-50 text-sky-600 flex items-center justify-center text-[10px] font-bold">8</div>
            План (по расписанию)
          </div>
          {Object.entries(STATUS_META).map(([k, m]) => (
            <div key={k} className="flex items-center gap-1.5">
              <div className={`w-5 h-5 rounded ${m.bg} ${m.text} flex items-center justify-center text-[10px] font-bold`}>
                {m.label}
              </div>
              {m.title}
            </div>
          ))}
        </div>

        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <CalendarDays className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-medium text-amber-900">Как определяется статус</div>
            <ul className="text-amber-800 mt-1 text-xs space-y-1 list-disc pl-4">
              <li><b>План</b> — будущие дни показывают плановые часы из опубликованного расписания. По мере наступления дня они заменяются на факт (Я, НН, ПР и т.д.).</li>
              <li><b>Я (Явка)</b> — смена проведена. Вместо буквы «Я» в клетке отображается фактическое количество часов за день.</li>
              <li><b>В (Выходной)</b> — для почасовика в выходной/будний день без смены.</li>
              <li><b>ВВ (Выходной)</b> — для окладника в выходной (оплачивается окладом).</li>
              <li><b>Б (Больничный)</b> — есть запись больничного.</li>
              <li><b>ОТ (Отпуск)</b> — есть одобренный отпуск.</li>
              <li><b>НН (Неявка)</b> — причина отсутствия неизвестна.</li>
              <li><b>ПР (Прогул)</b> — отмечено в дисциплине.</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}