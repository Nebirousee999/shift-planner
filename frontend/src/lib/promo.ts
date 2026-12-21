import { useEffect, useState } from "react";

export const PROMO_CODE = "New2027_TRIAL65";
export const PROMO_DISCOUNT_PERCENT = 65;
export const PROMO_CYCLE_MS = 3 * 24 * 60 * 60 * 1000;
// Фиксированная точка отсчёта цикла (не менять — от неё считается остаток).
const PROMO_ANCHOR_MS = Date.UTC(2024, 0, 1, 0, 0, 0);

export function getPromoRemainingMs(now = Date.now()): number {
  const elapsed = now - PROMO_ANCHOR_MS;
  const pos = ((elapsed % PROMO_CYCLE_MS) + PROMO_CYCLE_MS) % PROMO_CYCLE_MS;
  return PROMO_CYCLE_MS - pos;
}

export function formatPromoCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0
    ? d + " д " + pad(h) + ":" + pad(m) + ":" + pad(s)
    : pad(h) + ":" + pad(m) + ":" + pad(s);
}

export function applyPromoDiscount(amount: number): number {
  return Math.round(amount * (1 - PROMO_DISCOUNT_PERCENT / 100) * 100) / 100;
}

export function usePromoCountdown() {
  const [remaining, setRemaining] = useState<number>(() => getPromoRemainingMs());
  useEffect(() => {
    const id = setInterval(() => setRemaining(getPromoRemainingMs()), 1000);
    return () => clearInterval(id);
  }, []);
  return {
    remainingMs: remaining,
    isActive: remaining > 0,
    text: formatPromoCountdown(remaining),
  };
}
