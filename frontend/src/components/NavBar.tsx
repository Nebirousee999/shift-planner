import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Calendar, Users, CalendarDays, Clock, FileText,
  ArrowLeftRight, UserCircle, LogOut, Palmtree,
  FileSpreadsheet, BarChart3, HelpCircle, AlertCircle, Wallet,
  MapPin, History, ListChecks, MessageSquare,
} from "lucide-react";
import { useAuth } from "../store/auth";
import { useNotifications } from "../store/notifications";
import { useOrganization } from "../store/organization";
import { supportApi } from "../api/support";
import { api } from "../api/client";
import { trackEvent } from "../lib/metrika";
import { confirmDialog } from "../store/dialogs";
import { useState, useRef } from "react";
import LocationSwitcher from "./LocationSwitcher";
import NotificationBell from "./NotificationBell";
import TariffStatusStrip from "./TariffStatusStrip";

type TabLink = {
  path: string;
  label: string;
  icon: React.ElementType;
  hideIfTimeTrackingOff?: boolean;
};
type TabCategory = { id: string; label: string; links: TabLink[] };

const CATEGORIES: TabCategory[] = [
  {
    id: "schedule",
    label: "Расписание",
    links: [
      { path: "/weeks", label: "Недели", icon: CalendarDays },
      { path: "/locations", label: "Точки", icon: MapPin },
      { path: "/templates", label: "Шаблоны", icon: Calendar },
      { path: "/time", label: "Учёт времени", icon: Clock, hideIfTimeTrackingOff: true },
      { path: "/swaps", label: "Обмены", icon: ArrowLeftRight },
    ],
  },
  {
    id: "users",
    label: "Пользователи",
    links: [
      { path: "/team", label: "Сотрудники", icon: Users },
      { path: "/vacations", label: "Отпуска", icon: Palmtree },
      { path: "/sick-leaves", label: "Больничные", icon: AlertCircle },
    ],
  },
  {
    id: "analytics",
    label: "Аналитика",
    links: [
      { path: "/analytics", label: "Статистика", icon: BarChart3 },
      { path: "/history", label: "История действий", icon: History },
    ],
  },
  {
    id: "documents",
    label: "Документация",
    links: [
      { path: "/timesheet", label: "Табель", icon: FileSpreadsheet },
      { path: "/documents", label: "Документы", icon: FileText },
    ],
  },
];

const ADMIN_EMAIL = String(import.meta.env.VITE_ADMIN_EMAIL ?? "prihodko999@inbox.ru").trim().toLowerCase();
const isAdminEmail = (email?: string | null) => String(email ?? "").trim().toLowerCase() === ADMIN_EMAIL;

function isActive(pathname: string, path: string): boolean {
  const cleanPathname = pathname.replace(/^\/demo/, "");
  return cleanPathname === path || cleanPathname.startsWith(path + "/");
}

function Badge({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <span className="absolute top-[2px] -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
      {value > 99 ? "99+" : value}
    </span>
  );
}

export default function NavBar() {

  const [isGuest, setIsGuest] = useState(false);
  const [emailAttached, setEmailAttached] = useState(false);
  const [showEmailInput, setShowEmailInput] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailError, setEmailError] = useState(false);
  const [emailMode, setEmailMode] = useState<"input" | "taken" | "login">("input");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [highlightPanel, setHighlightPanel] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkGuestStatus = () => {
      setIsGuest(localStorage.getItem("isGuest") === "true");
      setEmailAttached(localStorage.getItem("guestEmailAttached") === "true");
    };
    checkGuestStatus();
    window.addEventListener("storage", checkGuestStatus);
    window.addEventListener("guest-email-attached", checkGuestStatus);
    return () => {
      window.removeEventListener("storage", checkGuestStatus);
      window.removeEventListener("guest-email-attached", checkGuestStatus);
    };
  }, []);

  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDemo = pathname.startsWith("/demo");
  const prefix = isDemo ? "/demo" : "";
  const { user, logout } = useAuth();
  
  const { vacationsPending, swapsIncoming, shiftChangesIncoming, timeOffsPending = 0, swapsAvailable = 0, refresh } = useNotifications();
  
  const org = useOrganization((s) => s.org);
  const [supportUnread, setSupportUnread] = useState(0);

  useEffect(() => {
    if (user?.email !== ADMIN_EMAIL) return;
    
    const updateCount = () => {
      supportApi.adminGetUnreadCount().then(setSupportUnread).catch(() => {});
    };

    updateCount();
    const interval = setInterval(updateCount, 10000);
    
    // 🔥 Слушаем событие из панели поддержки для мгновенного сброса
    window.addEventListener("support-unread-update", updateCount);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener("support-unread-update", updateCount);
    };
  }, [user?.email]);

  
  
    const isAdmin = isDemo || user?.role === "OWNER" || user?.role === "MANAGER";

  const timeTrackingOn = org?.timeTrackingEnabled === true;

  const visibleCategories = CATEGORIES.map((cat) => {
    let links = cat.links.filter((link) => !(link.hideIfTimeTrackingOff && !timeTrackingOn));
    // В демо-режиме и режиме гостя скрываем "Историю действий"
    if (isDemo || isGuest) {
      links = links.filter((link) => link.path !== "/history" && link.path !== "/locations");
    }
    return { ...cat, links };
  });

  const currentCategory = (() => {
    for (const cat of visibleCategories) {
      for (const link of cat.links) {
        if (isActive(pathname, link.path)) {
          return cat;
        }
      }
    }
    return null;
  })();

  useEffect(() => {
    if (!isAdmin) return;
    refresh();
    const interval = setInterval(refresh, 30_000);
    return () => clearInterval(interval);
  }, [isAdmin, refresh]);

  // Функция для отправки цели только 1 раз на браузер
  const trackOnce = (eventName: string) => {
    const key = `tracked_${eventName}`;
    if (!localStorage.getItem(key)) {
      trackEvent(eventName);
      localStorage.setItem(key, "true");
    }
  };

  const handleLogout = () => {
    logout();
    localStorage.removeItem("activeLocationId");
    // Не уводим на /login: после выхода пользователь попадает в гостевой режим.
    // App.initGuest (эффект на token) создаст гостевую сессию и перезагрузит страницу;
    // а мы заранее уходим с приватной страницы, чтобы не рендерить её с user=null.
    navigate(prefix + "/dashboard");
  };

  const focusEmailInput = () => {
    trackOnce("nav_click_login_open");
    setShowEmailInput(true);
    setEmailMode("input");
    setLoginPassword("");
    setLoginError(false);
    setSentNote(false);
    setTimeout(() => {
      emailInputRef.current?.focus();
    }, 100);
  };

  useEffect(() => {
    const openGuestLogin = () => {
      if (showEmailInput) {
        // Панель уже открыта — скроллим наверх и мигаем
        window.scrollTo({ top: 0, behavior: "smooth" });
        setHighlightPanel(true);
        setTimeout(() => setHighlightPanel(false), 2000);
      } else {
        focusEmailInput();
      }
    };
    window.addEventListener("show-guest-login", openGuestLogin);
    return () => window.removeEventListener("show-guest-login", openGuestLogin);
  }, [showEmailInput]);

  // ─── Сотрудник ──────────────────────────────────────
  // ─── Логика "занятого" email (как в WalletPage) ────────
  const handleAttachEmail = async () => {
    if (!guestEmail.includes("@")) {
      setEmailError(true);
      return;
    }
    try {
      // Достаем данные гостя из localStorage, чтобы перенести их на сервер
      const dbStr = localStorage.getItem("guest_db");
      const db = dbStr ? JSON.parse(dbStr) : { users: [], weeks: [] };
      
      // Исключаем владельца, чтобы он не дублировался
      const employees = (db.users || []).filter((u: any) => u.role !== "OWNER").map((u: any) => ({
        id: u.id,
        name: u.name,
        position: u.position || "",
        rate: Number(u.hourlyRate) || 300,
        color: u.color || "#3B82F6",
        locationIds: u.locationIds || [],
        areaIds: u.areaIds || [],
      }));
      
      const startDate = db.weeks && db.weeks.length > 0 ? db.weeks[0].weekStartDate : new Date().toISOString().slice(0, 10);
      
      const guestData = {
        startDate,
        employees: employees.length > 0 ? employees : [{ id: "default1", name: "Сотрудник 1", startTime: "09:00", endTime: "18:00", cycle: "2/2" }],
        weeks: db.weeks || [],
        locations: db.locations || [],
        areas: db.areas || [],
        positions: db.positions || [],
        templates: db.templates || []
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
      localStorage.setItem("guest_migrated", "true");
      localStorage.setItem("migrated_email", guestEmail);
      localStorage.removeItem("isGuest");
      localStorage.removeItem("guestEmailAttached");
      localStorage.removeItem("guest_db");
      localStorage.removeItem("guest_workspace");
      
      trackEvent("guest_week_attach_email");
      
      // Перекидываем в реальный личный кабинет
      window.location.href = "/dashboard";
    } catch (e: any) {
      const err = e.response?.data?.error ?? e.response?.data?.message ?? "";
      if (e.response?.status === 409 || String(err).includes("занят") || String(err).includes("зарегистрирован")) {
        setEmailError(false);
        setEmailMode("login");
        return;
      }
      setEmailError(true);
      alert(err || "Ошибка привязки почты");
    }
  };

  const handleLogin = async () => {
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
      localStorage.setItem("token", tk);
      if (data?.user) { localStorage.setItem("user", JSON.stringify(data.user)); }
      localStorage.removeItem("isGuest");
      localStorage.removeItem("guestEmailAttached");
      localStorage.removeItem("guest_db");
      localStorage.removeItem("guest_db_version");
      localStorage.removeItem("guest_workspace");
      localStorage.removeItem("guest_shifts");
      localStorage.removeItem("logged_out");
      localStorage.removeItem("activeLocationId");
      localStorage.setItem("guest_migrated", "true");
      localStorage.setItem("migrated_email", guestEmail);
      window.location.reload();
    } catch (e: any) {
      const err = e.response?.data?.error ?? e.response?.data?.message ?? "";
      if (e.response?.status === 401 || String(err).includes("Неверный")) {
        setLoginError(true);
      } else {
        alert(err || "Ошибка входа");
      }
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
        alert("Не удалось отправить письмо — смотрите консоль бэкенда.");
        return;
      }
      setSentNote(true);
      setLoginPassword("");
      setLoginError(false);
    } catch (e: any) {
      console.error("❌ handleResetPassword:", e);
      alert("Ошибка отправки пароля: " + (e?.message ?? e));
    } finally {
      setResetting(false);
    }
  };

  const guestEmailPanel = (
    <div className="mt-2 p-3 bg-white border border-amber-200 rounded-xl text-left w-full">
      {emailMode === "login" && (
        <div className="mb-3">
          <p className="text-sm text-amber-900 mb-2">
            Эта почта уже зарегистрирована. Введите другую почту ниже — или, если это ваша почта, введите пароль и войдите в свой профиль.
          </p>
          {sentNote && (
            <p className="text-sm text-emerald-700 mb-2">Пароль выслан на почту — проверьте входящие и введите его ниже.</p>
          )}
          {loginError && (
            <p className="text-sm text-rose-600 mb-2">
              Пароль введен неверно.{" "}
              <button type="button" onClick={handleResetPassword} disabled={resetting} className="underline font-semibold hover:no-underline">
                {resetting ? "Отправляем..." : "Восстановить пароль"}
              </button>
            </p>
          )}
          <div className="flex gap-2">
            <input
              type="password"
              value={loginPassword}
              onChange={(e) => { setLoginPassword(e.target.value); setLoginError(false); }}
              placeholder="Пароль"
              className={`py-1.5 px-3 text-sm w-full max-w-xs rounded-lg bg-white border ${loginError ? "border-red-500 ring-2 ring-red-500/20" : "border-amber-300"}`}
            />
            <button onClick={() => { trackOnce("nav_click_login_submit"); handleLogin(); }} className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors whitespace-nowrap">
              Войти
            </button>
          </div>
        </div>
      )}
      <p className="text-sm text-amber-900 mb-2">
        {emailMode === "input" ? "Укажите почту — сохраним ваш график, сотрудников и настройки. Ничего не потеряется:" : "Или укажите другую почту:"}
      </p>
      <div className="flex gap-2">
        <input
          ref={emailInputRef}
          type="email"
          value={guestEmail}
          onChange={(e) => { setGuestEmail(e.target.value); setEmailError(false); }}
          placeholder="Ваша почта"
          className={`py-1.5 px-3 text-sm w-full max-w-xs rounded-lg bg-white border ${emailError ? "border-red-500 ring-2 ring-red-500/20" : "border-amber-300"}`}
        />
        <button onClick={() => { trackOnce("nav_click_attach"); handleAttachEmail(); }} className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors whitespace-nowrap">
          Сохранить график
        </button>
      </div>
      <p className="text-xs text-slate-500 mt-2">Создадим аккаунт и пришлём пароль на почту</p>
    </div>
  );

  const guestBanner = isGuest && !emailAttached && (
    <div className={`bg-amber-50 border-b border-amber-200 w-full shadow-sm transition-all duration-300 ${
      highlightPanel ? "ring-4 ring-amber-400 ring-inset animate-pulse" : ""
    }`}>
      <div className="max-w-7xl mx-auto px-4 py-2 flex flex-col items-center justify-center gap-2">
        <div className="text-amber-800 text-sm font-medium flex items-center gap-2 text-center">
          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Вы зашли как гость. Чтобы не потерять данные,{" "}
            <button onClick={() => { trackOnce("nav_click_login_open"); if (showEmailInput) setEmailError(true); else setShowEmailInput(true); }} className="underline font-bold hover:text-amber-900 transition-colors">
              введите вашу почту
            </button>.
          </span>
        </div>
        {showEmailInput && guestEmailPanel}
      </div>
    </div>
  );

  if (!isAdmin) {
    return (
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 backdrop-blur-sm bg-white/90">
      {guestBanner}
        {(!isGuest || emailAttached) && !isDemo && <TariffStatusStrip />}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-4 flex items-center justify-between gap-2 sm:gap-4 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <button onClick={() => navigate(prefix + "/dashboard")} className="flex items-center gap-2 shrink-0">
              <img src="/favicon.svg" alt="Логотип" className="w-8 h-8 object-contain" />
            </button>

            <nav className="flex items-center gap-1 overflow-x-auto whitespace-nowrap pb-1 sm:pb-0 scrollbar-none flex-1">
              <button onClick={() => navigate(prefix + "/dashboard")} className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/dashboard") ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
                Дашборд
              </button>
              <button onClick={() => navigate(prefix + "/my")} className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/my") ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
                Мой график
              </button>
              <button onClick={() => navigate(prefix + "/swaps")} className={`relative px-3 py-1.5 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/swaps") ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
                Обмены
                <Badge value={swapsAvailable} />
              </button>
              <button onClick={() => navigate(prefix + "/my-analytics")} className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/my-analytics") ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:bg-slate-100"}`}>
                Аналитика
              </button>
            </nav>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
            {!isDemo && isAdminEmail(user?.email) && (
              <button onClick={() => navigate("/admin-support")} className="relative flex items-center justify-center p-2 rounded-lg text-sm text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors" title="Панель поддержки">
                <MessageSquare className="w-4 h-4" />
                <Badge value={supportUnread} />
              </button>
            )}
            {!isDemo && !isGuest && (<button
              onClick={() => navigate("/help")}
              className={`relative flex items-center justify-center p-2 rounded-lg text-sm transition-colors ${
                isActive(pathname, prefix + "/help")
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
              title="Справка"
            >
              <HelpCircle className="w-4 h-4" />
            </button>)}

            {(!isGuest || emailAttached) ? (
              <>
                <button
                  onClick={() => navigate("/profile")}
                  className={`relative flex items-center justify-center p-2 rounded-lg text-sm transition-colors ${
                    isActive(pathname, prefix + "/profile")
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                  title="Профиль"
                >
                  <UserCircle className="w-4 h-4" />
                </button>
                <button
                  onClick={handleLogout}
                  className="flex items-center justify-center p-2 rounded-lg text-sm text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="Выйти"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={focusEmailInput}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors"
              >
                Войти
              </button>
            )}
          </div>

        </div>
      </header>
    );
  }

  // ─── Админ ──────────────────────────────────────────
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 backdrop-blur-sm bg-white/95">
      {guestBanner}
      {(!isGuest || emailAttached) && !isDemo && <TariffStatusStrip />}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <button onClick={() => navigate(prefix + "/dashboard")} className="flex items-center gap-2 shrink-0">
            <img src="/favicon.svg" alt="Логотип" className="w-8 h-8 rounded-lg object-cover" />
            <span className="font-semibold text-slate-900 hidden sm:inline">Планировщик</span>
          </button>

          <nav className="flex items-center gap-2 overflow-x-auto pt-1">
            {visibleCategories.map((cat) => {
              const active = currentCategory?.id === cat.id;
              const firstLink = cat.links[0];
              if (!firstLink) return null;

              let badge = 0;
              if (cat.id === "users") badge = vacationsPending;
              if (cat.id === "schedule") badge = swapsIncoming + shiftChangesIncoming + timeOffsPending;

              return (
                <button
                  key={cat.id}
                  onClick={() => navigate(prefix + firstLink.path)}
                  className={`relative inline-flex items-center px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors ${
                    active ? "bg-brand-50 text-brand-700 font-medium" : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <span>{cat.label}</span>
                  <Badge value={badge} />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationBell />
          {!isDemo && !isGuest && (<button onClick={() => window.dispatchEvent(new Event("show-onboarding"))} className="relative flex items-center justify-center p-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100 transition-colors" title="С чего начать">
            <ListChecks className="w-4 h-4" />
          </button>)}
          
          {!isDemo && isAdminEmail(user?.email) && (
            <button onClick={() => navigate("/admin-support")} className="relative flex items-center justify-center p-2 rounded-lg text-sm text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors" title="Панель поддержки">
              <MessageSquare className="w-4 h-4" />
              <Badge value={supportUnread} />
            </button>
          )}

          {!isDemo && !isGuest && (<button onClick={() => navigate("/help")} className={`relative flex items-center justify-center p-2 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/help") ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`} title="Справка">
            <HelpCircle className="w-4 h-4" />
          </button>)}
          {!isDemo && user?.role === "OWNER" && (
            <button onClick={() => navigate("/wallet")} className={`relative flex items-center justify-center p-2 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/wallet") ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`} title="Текущий тариф">
              <Wallet className="w-4 h-4" />
            </button>
          )}

          {(!isGuest || emailAttached) ? (
            <>
              <button onClick={() => navigate("/profile")} className={`relative flex items-center justify-center p-2 rounded-lg text-sm transition-colors ${isActive(pathname, prefix + "/profile") ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`} title="Профиль">
                <UserCircle className="w-4 h-4" />
              </button>
              {isDemo ? (
              <button onClick={() => navigate("/login?mode=register")} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 transition-colors">
                Зарегистрироваться
              </button>
            ) : (
              <button onClick={handleLogout} className="flex items-center justify-center p-2 rounded-lg text-sm text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors" title="Выйти">
                <LogOut className="w-4 h-4" />
              </button>
            )}
            </>
          ) : (
            <button
              onClick={focusEmailInput}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors"
            >
              Войти
            </button>
          )}
        </div>
      </div>

      {/* Подменю активной категории */}
      {currentCategory && currentCategory.links.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-stretch gap-3">
            <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0 pt-1 pb-1">
              {currentCategory.links.map((link) => {
                const Icon = link.icon;
                const active = isActive(pathname, link.path);

                let badge = 0;
                if (link.path === "/vacations") badge = vacationsPending;
                if (link.path === "/swaps") badge = swapsIncoming + swapsAvailable;
                if (link.path === "/weeks") badge = shiftChangesIncoming + timeOffsPending;

                return (
                  <button
                    key={link.path}
                    onClick={() => navigate(prefix + link.path)}
                    className={`relative inline-flex items-center gap-2 px-3 py-2 text-sm whitespace-nowrap border-b-2 transition-colors ${
                      active ? "border-brand-600 text-brand-700 font-medium" : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{link.label}</span>
                    <Badge value={badge} />
                  </button>
                );
              })}
            </div>

            {currentCategory.id === "schedule" && (
              <div className="flex items-center shrink-0 py-1.5">
                <LocationSwitcher />
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
