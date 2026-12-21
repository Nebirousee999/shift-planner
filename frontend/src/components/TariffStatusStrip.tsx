import { useEffect, useState } from "react";
import { paymentsApi, type CurrentSubscription } from "../api/payments";

const pluralDays = (n: number) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "день";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "дня";
  return "дней";
};

export default function TariffStatusStrip() {
  const [sub, setSub] = useState<CurrentSubscription | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      paymentsApi
        .current()
        .then((d) => { if (alive) setSub(d); })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!sub) return null;

  let label = String(sub.tariffId || "free").toLowerCase();
  let suffix = "";

  if (sub.isTrial || sub.tariffId === "pro") {
    label = "pro";
    if (sub.daysLeft !== null && sub.daysLeft !== undefined) {
      suffix = `: осталось ${sub.daysLeft} ${pluralDays(sub.daysLeft)}`;
    }
  } else if (sub.tariffId === "business") {
    label = "business";
    if (sub.daysLeft !== null && sub.daysLeft !== undefined) {
      suffix = `: осталось ${sub.daysLeft} ${pluralDays(sub.daysLeft)}`;
    }
  } else {
    label = "free";
  }

  return (
    <div className="w-full bg-gradient-to-r from-brand-50 via-violet-50 to-brand-50 border-b border-brand-100 text-center text-xs sm:text-sm font-medium text-slate-700 py-1.5 px-4">
      Текущий тариф <span className="font-bold text-brand-700">{label}</span>{suffix}
    </div>
  );
}
