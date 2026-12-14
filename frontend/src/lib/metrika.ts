declare global {
  interface Window {
    ym: (id: number, action: string, ...args: any[]) => void;
  }
}

const COUNTER_ID = 114078577;

export function trackEvent(eventName: string, params?: Record<string, any>) {
  console.log(`[Metrika] Попытка отправить: ${eventName}`, params);
  try {
    if (typeof window !== "undefined" && typeof window.ym === "function") {
      window.ym(COUNTER_ID, "reachGoal", eventName, params);
      console.log(`[Metrika] ✅ УСПЕШНО отправлено: ${eventName}`);
    } else {
      console.warn(`[Metrika] ❌ ОШИБКА: window.ym не найден. Возможно, включен AdBlock или скрипт не загрузился.`);
    }
  } catch (e) {
    console.error("[Metrika] ❌ Ошибка при вызове ym:", e);
  }
}

// Цель для трафика из рекламной кампании «Нормы».
// Срабатывает только при utm_campaign, начинающемся с norma.
export const trackCalcEnter = (campaign: string) => {
  // Без дедупа: reachGoal в рамках одного визита Метрика считает один раз,
  // а дедуп по sessionStorage занижал бы повторные заходы из объявления.
  trackEvent("calc_from_norma", { campaign });
};

export const trackOnce = (eventName: string) => {
  const key = `tracked_${eventName}`;
  try {
    if (!sessionStorage.getItem(key)) {
      trackEvent(eventName);
      sessionStorage.setItem(key, "true");
    } else {
      console.log(`[Metrika] ⏭️ Пропущено (уже было в этой сессии): ${eventName}`);
    }
  } catch (e) {
    console.warn("[Metrika] sessionStorage недоступен, шлем без дедупа", e);
    trackEvent(eventName);
  }
};
