import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Wallet, CheckCircle2, AlertTriangle, Loader2, FlaskConical, Sparkles, Tag } from "lucide-react";
import { useAuth } from "../store/auth";
import { paymentsApi, type CurrentSubscription, type Payment } from "../api/payments";
import { api } from "../api/client";
import { trackEvent } from "../lib/metrika";
import NavBar from "../components/NavBar";
import { PROMO_CODE, PROMO_DISCOUNT_PERCENT, applyPromoDiscount, usePromoCountdown } from "../lib/promo";

const TARIFFS = {
  free: {
    name: "Free",
    features: ["3 сотрудника", "1 точка", "Базовый график смен"],
  },
  pro: {
    name: "Pro",
    features: [
      "До 20 сотрудников",
      "Аналитика и переработки",
      "Отпуска и больничные",
      "Документы по ТК (10+)",
      "Свой шаблон .docx",
    ],
  },
  business: {
    name: "Business",
    features: [
      "Неограниченно сотрудников",
      "До 5 точек",
      "Всё из Pro +",
      "API и интеграция с 1С",
      "Приоритетная поддержка",
    ],
  },
};

const PRICES = {
  pro: { monthly: 990, yearly: 9480 },
  business: { monthly: 2490, yearly: 23880 },
};

const fmtMoney = (n: number) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";

export default function WalletPage() {
  const { user, token } = useAuth();
  const isAdmin = user?.email === import.meta.env.VITE_ADMIN_EMAIL;
  const [searchParams] = useSearchParams();
  const isTrialRequest = searchParams.get("trial") === "true";
  const [activatingTrial, setActivatingTrial] = useState(false);

  const handleStartTrial = async (force = false) => {
    if (isGuest && !force) {
      setPendingAction({ type: 'trial' });
      setShowEmailInput(true);
      setEmailMode("input");
      setLoginPassword("");
      setLoginError(false);
      setSentNote(false);
      return;
    }
    setActivatingTrial(true);
    try {
      await fetch(`${import.meta.env.VITE_API_URL ?? "http://localhost:3001/api"}/payments/start-trial`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      window.location.reload();
    } catch (e) {
      alert("Ошибка активации");
    } finally {
      setActivatingTrial(false);
    }
  };
  const [testPaying, setTestPaying] = useState<"monthly" | "yearly" | null>(null);
  const [showEmailInput, setShowEmailInput] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailError, setEmailError] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ type: 'trial' } | { type: 'pay'; tariffId: 'pro' | 'business'; overrideYearly?: boolean } | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [emailMode, setEmailMode] = useState<"input" | "taken" | "login">("input");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [resetting, setResetting] = useState(false);
  useEffect(() => {
    setIsGuest(localStorage.getItem("isGuest") === "true" && localStorage.getItem("guestEmailAttached") !== "true");
  }, []);
  const checkoutPlan = searchParams.get("checkout") as "pro" | "business" | null;

  const [current, setCurrent] = useState<CurrentSubscription | null>(null);
  const [history, setHistory] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState<string | null>(null);
  const [yearly, setYearly] = useState(false);
  const __rawPromo = (searchParams.get("promo") ?? "").trim();
  const promoFromQuery = (__rawPromo === "${PROMO_CODE}" ? PROMO_CODE : __rawPromo).toUpperCase();
  const [promoInput, setPromoInput] = useState(promoFromQuery);
  const [promoApplied, setPromoApplied] = useState(promoFromQuery === PROMO_CODE.toUpperCase());
  const [promoError, setPromoError] = useState(false);
  const promoCountdown = usePromoCountdown();

  useEffect(() => {
    Promise.all([paymentsApi.current(), paymentsApi.history()])
      .then(([c, h]) => {
        setCurrent(c);
        setHistory(h);
        setLoading(false);

        // 🎯 Авто-оплата: если пришёл с лендинга с намерением купить
        if (checkoutPlan && c && (c.tariffId === "free" || (c as any).isTrial)) {
          // Восстанавливаем yearly из sessionStorage
          let pendingYearly = false;
          try {
            const pending = sessionStorage.getItem("pendingCheckout");
            if (pending) {
              pendingYearly = JSON.parse(pending).yearly === true;
            }
          } catch {}

          sessionStorage.removeItem("pendingCheckout");
          setYearly(pendingYearly);

          // Небольшая пауза, чтобы UI отрисовался
          setTimeout(() => {
            handlePay(checkoutPlan, pendingYearly);
          }, 500);
        } else {
          // Если оплата не нужна (уже есть Pro) — просто чистим флаг
          sessionStorage.removeItem("pendingCheckout");
        }
      })
      .catch(() => {
        alert("Ошибка загрузки данных кошелька");
        setLoading(false);
      });
  }, [checkoutPlan]);

  const handleTestPay = async (yearly: boolean = false) => {
    setTestPaying(yearly ? "yearly" : "monthly");
    try {
      const amount = yearly ? 2 : 1;
      const desc = yearly ? "Тестовая оплата 2₽ (Pro на ГОД)" : "Тестовая оплата 1₽ (Pro на 30 дней)";
      
      const { confirmationUrl } = await paymentsApi.create("pro", amount, desc);
      window.location.href = confirmationUrl;
    } catch (e: any) {
      alert(e.response?.data?.error ?? "Ошибка создания тестового платежа");
      setTestPaying(null);
    }
  };

  const handlePay = async (tariffId: "pro" | "business", overrideYearly?: boolean, force = false) => {
    if (isGuest && !force) {
      setPendingAction({ type: 'pay', tariffId, overrideYearly });
      setShowEmailInput(true);
      setEmailMode("input");
      setLoginPassword("");
      setLoginError(false);
      setSentNote(false);
      return;
    }
    trackEvent("ym-begin-checkout", { tariff: tariffId });
    const useYearly = overrideYearly !== undefined ? overrideYearly : yearly;
    setPaying(tariffId);
    try {
      const baseAmount = useYearly ? PRICES[tariffId].yearly : PRICES[tariffId].monthly;
      const discountApplicable = promoApplied && promoCountdown.isActive && tariffId === "pro";
      const amount = discountApplicable ? applyPromoDiscount(baseAmount) : baseAmount;
      const desc = `Тариф ${TARIFFS[tariffId].name} на ${useYearly ? "год" : "месяц"}${discountApplicable ? ` (промокод ${PROMO_CODE}, -${PROMO_DISCOUNT_PERCENT}%)` : ""}`;
      const { confirmationUrl } = await paymentsApi.create(tariffId, amount, desc, discountApplicable ? PROMO_CODE : undefined);
      window.location.href = confirmationUrl;
    } catch (e: any) {
      alert(e.response?.data?.error ?? "Ошибка создания платежа");
      setPaying(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <NavBar />
        <div className="max-w-4xl mx-auto p-8 text-center text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
          Загрузка...
        </div>
      </div>
    );
  }

  const handleAttachEmail = async () => {
    if (!guestEmail.includes("@")) {
      setEmailError(true);
      return;
    }
    try {
      const res: any = await api.post("/auth/update-email", { email: guestEmail });
      const body = res?.data ?? res;
      const status = res?.status ?? res?.response?.status;
      // GUARD-RESP: клиент может не бросать ошибку на 4xx — проверяем ответ явно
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
      trackEvent("wallet_attach_email");
      localStorage.setItem("guest_migrated", "true");
      localStorage.setItem("migrated_email", guestEmail);
      setIsGuest(false);
      setShowEmailInput(false);
      setEmailMode("input");
      if (pendingAction) {
        if (pendingAction.type === 'trial') {
          handleStartTrial(true);
        } else if (pendingAction.type === 'pay') {
          handlePay(pendingAction.tariffId, pendingAction.overrideYearly, true);
        }
        setPendingAction(null);
      }
    } catch (e: any) {
      const err = e.response?.data?.error ?? e.response?.data?.message ?? e.message ?? "";
      if (e.response?.status === 409 || String(err).includes("занят")) {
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
      const res: any = await api.post("/auth/login", { email: guestEmail.trim().toLowerCase(), password: loginPassword.trim() });
      const data = res?.data ?? res;
      const tk = data?.token ?? data?.accessToken;
      // GUARD-TOKEN: флаги меняем только если вход реально удался
      if (!tk || data?.error) {
        setLoginError(true);
        return;
      }
      localStorage.setItem("guestEmailAttached", "true");
      localStorage.setItem("isGuest", "false");
      localStorage.setItem("token", tk);
      localStorage.removeItem("activeLocationId");
      if (pendingAction?.type === "trial") {
        await fetch(`${import.meta.env.VITE_API_URL ?? "http://localhost:3001/api"}/payments/start-trial`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tk}` },
        });
        setPendingAction(null);
        window.location.reload();
        return;
      }
      if (pendingAction?.type === "pay") {
        try { sessionStorage.setItem("pendingCheckout", JSON.stringify({ yearly: !!pendingAction.overrideYearly })); } catch {}
        setPendingAction(null);
        window.location.href = `/wallet?checkout=${pendingAction.tariffId}`;
        return;
      }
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
    console.log("📧 handleResetPassword: клик получен, отправляю запрос на", guestEmail);
    setResetting(true);
    try {
      const base = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";
      const res = await fetch(`${base}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: guestEmail.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => null);
      console.log("📧 handleResetPassword: ответ сервера:", res.status, data);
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
    <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl text-left">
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
            <button
              onClick={handleLogin}
              className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors whitespace-nowrap"
            >
              Войти
            </button>
          </div>
        </div>
      )}
      <p className="text-sm text-amber-900 mb-2">
        {emailMode === "input" ? "Введите вашу почту, чтобы сохранить данные:" : "Или укажите другую почту:"}
      </p>
      <div className="flex gap-2">
        <input
          type="email"
          value={guestEmail}
          onChange={(e) => { setGuestEmail(e.target.value); setEmailError(false); }}
          placeholder="your@email.ru"
          className={`py-1.5 px-3 text-sm w-full max-w-xs rounded-lg bg-white border ${emailError ? "border-red-500 ring-2 ring-red-500/20" : "border-amber-300"}`}
        />
        <button
          onClick={handleAttachEmail}
          className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors whitespace-nowrap"
        >
          Привязать
        </button>
      </div>
    </div>
  );

  const currentTariffId = current?.tariffId ?? "free";
  const isTrial = (current as any)?.isTrial === true;
  const meta = TARIFFS[currentTariffId];
  const isPaid = currentTariffId !== "free";
  const expired = current?.tariffExpiresAt && !current.isActive;
  const proBasePrice = yearly ? PRICES.pro.yearly : PRICES.pro.monthly;
  const proFinalPrice = promoApplied ? applyPromoDiscount(proBasePrice) : proBasePrice;

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-7 h-7 text-brand-600" /> Кошелек
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Управление тарифом, оплата подписки и история платежей
          </p>
        </div>

        {isTrial && current && (
          <div className="mb-6 rounded-2xl p-4 bg-gradient-to-r from-emerald-50 to-brand-50 border-2 border-emerald-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <div className="font-semibold text-emerald-900">
                Пробный период Pro: {current.daysLeft ?? 0} {(current.daysLeft ?? 0) === 1 ? "день" : (current.daysLeft ?? 0) < 5 ? "дня" : "дней"} осталось
              </div>
              <div className="text-emerald-700 mt-1">
                Все Pro-функции активны. Чтобы сохранить их, оформите подписку до окончания триала — данные и настройки не потеряются.
              </div>
            </div>
          </div>
        )}

        {isTrialRequest && currentTariffId === "free" && (
          <div className="mb-6 rounded-2xl p-6 bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-300 shadow-sm text-center animate-fade-in">
            <h3 className="text-xl font-bold text-amber-900 mb-2">Разблокировать Pro на 14 дней</h3>
            <p className="text-amber-800 mb-4 text-sm">
              Вам доступны все функции: до 20 сотрудников, уведомления в MAX, аналитика и документы.
            </p>
            <button
              onClick={() => handleStartTrial()}
              disabled={activatingTrial}
              className="inline-flex items-center gap-2 bg-amber-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-amber-700 shadow-md transition-all disabled:opacity-50"
            >
              {activatingTrial ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
              {activatingTrial ? "Активация..." : "Активировать Pro"}
            </button>

            {showEmailInput && pendingAction?.type === 'trial' && (guestEmailPanel)}
          </div>
        )}

        {currentTariffId !== "business" && (
          <div className="mb-6 rounded-2xl p-4 bg-gradient-to-r from-violet-50 to-brand-50 border-2 border-violet-200">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-violet-100 flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4 text-violet-700" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                  Новогодняя скидка {PROMO_DISCOUNT_PERCENT}% на тариф Pro
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold">
                    осталось {promoCountdown.text}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  Промокод <b>{PROMO_CODE}</b> — скидка {PROMO_DISCOUNT_PERCENT}% на тариф Pro.
                  {promoApplied && (
                    <span className="ml-1 text-emerald-700 font-semibold">
                      Pro: {fmtMoney(proFinalPrice)} / {yearly ? "год" : "мес"}
                    </span>
                  )}
                </div>
                <div className="flex gap-2 mt-3 flex-wrap items-center">
                  <input
                    value={promoInput}
                    onChange={(e) => { setPromoInput(e.target.value); setPromoError(false); }}
                    placeholder="Введите промокод"
                    className="py-1.5 px-3 text-sm w-full max-w-xs rounded-lg bg-white border border-violet-300"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const ok = promoInput.trim().toUpperCase() === PROMO_CODE.toUpperCase();
                      setPromoApplied(ok);
                      setPromoError(!ok);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors whitespace-nowrap"
                  >
                    Применить
                  </button>
                  {promoApplied && (
                    <span className="text-emerald-700 text-xs font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Промокод применён
                    </span>
                  )}
                  {promoError && (
                    <span className="text-rose-600 text-xs font-semibold">Промокод не найден</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Текущий тариф */}
        <div
          className={`rounded-2xl p-6 sm:p-8 mb-6 ${
            currentTariffId === "free"
              ? "bg-white border-2 border-slate-200"
              : currentTariffId === "pro"
              ? "bg-gradient-to-br from-brand-600 via-brand-700 to-brand-800 text-white shadow-xl"
              : "bg-gradient-to-br from-violet-600 via-violet-700 to-violet-800 text-white shadow-xl"
          }`}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <div className={`text-xs uppercase tracking-wide mb-1 ${isPaid ? "text-white/70" : "text-slate-400"}`}>
                Текущий тариф
              </div>
              <div className="text-3xl sm:text-4xl font-bold">{meta.name}</div>
            </div>
            {current?.tariffExpiresAt && (
              <div className="text-right text-sm">
                {current.isActive ? (
                  <>
                    <div className={isPaid ? "text-white/70" : "text-slate-500"}>
                      Активен до{" "}
                      {new Date(current.tariffExpiresAt).toLocaleDateString("ru-RU", {
                        day: "numeric", month: "long", year: "numeric",
                      })}
                    </div>
                    <div className={`text-xs mt-1 ${isPaid ? "text-white/80 font-semibold" : "text-slate-600"}`}>
                      {current.daysLeft} {current.daysLeft === 1 ? "день" : current.daysLeft! < 5 ? "дня" : "дней"} осталось
                    </div>
                  </>
                ) : (
                  <div className="text-rose-300 font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" /> Истёк
                  </div>
                )}
              </div>
            )}
          </div>

          <ul className="space-y-1.5 text-sm mb-6">
            {meta.features.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${isPaid ? "text-emerald-300" : "text-emerald-600"}`} />
                {f}
              </li>
            ))}
          </ul>

          {currentTariffId !== "business" && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handlePay("pro")}
                disabled={!!paying}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all disabled:opacity-50 ${
                  isPaid
                    ? "bg-white text-brand-700 hover:bg-slate-100"
                    : "bg-brand-600 text-white hover:bg-brand-700 shadow-sm"
                }`}
              >
                {paying === "pro" && <Loader2 className="w-4 h-4 animate-spin" />}
                {currentTariffId === "free" ? "Оформить Pro" : "Продлить Pro"} —{" "}
                {fmtMoney(proFinalPrice)} / {yearly ? "год" : "мес"}
                {promoApplied && (
                  <span className="line-through opacity-60 text-xs ml-1">{fmtMoney(proBasePrice)}</span>
                )}
              </button>
              {currentTariffId === "pro" && (
                <button
                  onClick={() => handlePay("business")}
                  disabled={!!paying}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium bg-white/20 border border-white/30 text-white hover:bg-white/30 transition-all disabled:opacity-50"
                >
                  {paying === "business" && <Loader2 className="w-4 h-4 animate-spin" />}
                  Улучшить до Business — {fmtMoney(yearly ? PRICES.business.yearly : PRICES.business.monthly)} / {yearly ? "год" : "мес"}
                </button>
              )}
            </div>
          )}
          {currentTariffId === "business" && (
            <button
              onClick={() => handlePay("business")}
              disabled={!!paying}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium bg-white text-violet-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {paying === "business" && <Loader2 className="w-4 h-4 animate-spin" />}
              Продлить Business — {fmtMoney(yearly ? PRICES.business.yearly : PRICES.business.monthly)} / {yearly ? "год" : "мес"}
            </button>
          )}

          {showEmailInput && pendingAction?.type === 'pay' && (guestEmailPanel)}
        </div>

        {/* 🧪 Тестовая оплата (только для админа) */}
        {isAdmin && (
          <div className="mb-6 p-4 bg-amber-50 border-2 border-dashed border-amber-300 rounded-2xl flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="font-semibold text-amber-900 flex items-center gap-2">
                <FlaskConical className="w-4 h-4" />
                Тестовая оплата
              </div>
              <div className="text-xs text-amber-700 mt-0.5">
                Реальный платёж 1 ₽ через YooKassa. Pro активируется на 30 дней.
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => handleTestPay(false)}
                disabled={!!testPaying}
                className="inline-flex items-center gap-2 bg-amber-600 text-white px-4 py-2 rounded-xl hover:bg-amber-700 disabled:opacity-50 text-sm font-medium shadow-sm whitespace-nowrap"
              >
                {testPaying === "monthly" && <Loader2 className="w-4 h-4 animate-spin" />}
                {testPaying === "monthly" ? "Создание..." : "Оплатить 1 ₽ (Мес)"}
              </button>
              <button
                onClick={() => handleTestPay(true)}
                disabled={!!testPaying}
                className="inline-flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-xl hover:bg-slate-900 disabled:opacity-50 text-sm font-medium shadow-sm whitespace-nowrap"
              >
                {testPaying === "yearly" && <Loader2 className="w-4 h-4 animate-spin" />}
                {testPaying === "yearly" ? "Создание..." : "Оплатить 2 ₽ (Год)"}
              </button>
            </div>
          </div>
        )}

        {/* Переключатель месяц/год */}
        {currentTariffId !== "business" && (
          <div className="flex items-center justify-center mb-6">
            <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-sm">
              <button
                onClick={() => setYearly(false)}
                className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-all ${
                  !yearly ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Месяц
              </button>
              <button
                onClick={() => setYearly(true)}
                className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-all inline-flex items-center gap-1.5 ${
                  yearly ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Год
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${yearly ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700"}`}>
                  −20%
                </span>
              </button>
            </div>
          </div>
        )}

        {/* История */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 font-semibold text-slate-900">
            История платежей
          </div>
          {history.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              У вас пока нет ни одного платежа
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((p) => {
                const meta = p.metadata as any;
                const isSuccess = p.status === "succeeded";
                const isCanceled = p.status === "canceled";
                return (
                  <div key={p.id} className="p-4 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {p.description}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {new Date(p.createdAt).toLocaleString("ru-RU")}
                        {meta?.tariffId && ` · ${meta.tariffId === "pro" ? "Pro" : "Business"}`}
                        {meta?.isYearly === "true" && " · Год"}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-slate-900">
                        {fmtMoney(Number(p.amount))}
                      </div>
                      <div
                        className={`text-xs font-medium ${
                          isSuccess ? "text-emerald-600" : isCanceled ? "text-rose-600" : "text-slate-500"
                        }`}
                      >
                        {isSuccess ? "Оплачено" : isCanceled ? "Отменён" : "В обработке"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <b>Важно:</b> при оплате вы будете перенаправлены на защищенную страницу ЮKassa.
            Тариф активируется автоматически в течение 1–2 минут после оплаты.
          </div>
        </div>
      </main>
    </div>
  );
}
