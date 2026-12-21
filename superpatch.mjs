// add-navbar-tariff-strip.mjs
// 1) TariffStatusStrip в NavBar (всегда: "Текущий тариф pro: осталось 14 дней").
// 2) NavBar чуть выше (padding +8px).
// 3) Плашка на дашборде: только за 3 дня до окончания активного Pro.
// 4) Фикс литерала ${PROMO_CODE} в ссылке.
import fs from 'fs';
import path from 'path';

if (!fs.existsSync('db/schema.ts') && fs.existsSync('shift-planner/db/schema.ts')) {
  process.chdir('shift-planner');
}

const read = (p) => fs.readFileSync(p, 'utf8');
const write = (p, content, hadCRLF) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, hadCRLF ? content.replace(/\n/g, '\r\n') : content, 'utf8');
};

// ─────────────────────────────────────────────────────────────
// 1. frontend/src/components/TariffStatusStrip.tsx
// ─────────────────────────────────────────────────────────────
{
  const target = 'frontend/src/components/TariffStatusStrip.tsx';
  const content = `import { useEffect, useState } from "react";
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
      suffix = \`: осталось \${sub.daysLeft} \${pluralDays(sub.daysLeft)}\`;
    }
  } else if (sub.tariffId === "business") {
    label = "business";
    if (sub.daysLeft !== null && sub.daysLeft !== undefined) {
      suffix = \`: осталось \${sub.daysLeft} \${pluralDays(sub.daysLeft)}\`;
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
`;
  fs.writeFileSync(target, content, 'utf8');
  console.log('✓ TariffStatusStrip.tsx: создан/обновлён');
}

// ─────────────────────────────────────────────────────────────
// 2. DashboardPage.tsx — плашка только за 3 дня до окончания Pro + фикс ссылки
// ─────────────────────────────────────────────────────────────
{
  const target = 'frontend/src/pages/DashboardPage.tsx';
  let raw = read(target);
  const had = /\r\n/.test(raw);
  let s = raw.replace(/\r\n/g, '\n');
  let changed = false;

  // 2.1 Ссылки на /wallet: чиним литерал ${PROMO_CODE}
  for (const [from, to] of [
    ['to="/wallet?promo=${PROMO_CODE}"', 'to={`/wallet?promo=${PROMO_CODE}`}'],
    ["to='/wallet?promo=${PROMO_CODE}'", 'to={`/wallet?promo=${PROMO_CODE}`}'],
  ]) {
    if (s.includes(from)) {
      s = s.replaceAll(from, to);
      changed = true;
    }
  }

  // 2.2 Условие показа плашки: только 3 дня до окончания активного Pro
  const oldCond = `  const trialDaysLeft = subscription?.isTrial ? (subscription.daysLeft ?? 0) : null;
  const trialExpired = !!subscription && !subscription.isTrial && subscription.tariffId === "free";
  const showTrialPromoBanner = !isEmployee && !!subscription && (
    (subscription.isTrial && (subscription.daysLeft ?? 0) <= 3) || trialExpired
  );`;

  const newCond = `  const isProSubscription = !!subscription && (subscription.isTrial || (subscription.tariffId === "pro" && subscription.isActive));
  const proDaysLeft = isProSubscription ? (subscription?.daysLeft ?? null) : null;
  const showTrialPromoBanner = !isEmployee && !!subscription && isProSubscription && proDaysLeft !== null && proDaysLeft >= 0 && proDaysLeft <= 3;`;

  if (s.includes(oldCond)) {
    s = s.replace(oldCond, newCond);
    changed = true;
  } else if (!s.includes('const isProSubscription')) {
    // fallback по строкам
    s = s.replace(/const trialDaysLeft = [^\n]+\n/, '  const isProSubscription = !!subscription && (subscription.isTrial || (subscription.tariffId === "pro" && subscription.isActive));\n');
    s = s.replace(/const trialExpired = [^\n]+\n/, '  const proDaysLeft = isProSubscription ? (subscription?.daysLeft ?? null) : null;\n');
    s = s.replace(
      /const showTrialPromoBanner = [\s\S]*?;\n/,
      'const showTrialPromoBanner = !isEmployee && !!subscription && isProSubscription && proDaysLeft !== null && proDaysLeft >= 0 && proDaysLeft <= 3;\n'
    );
    changed = true;
  }

  // 2.3 Заголовок плашки
  const oldTitleRegex = /\{trialExpired \? "Пробный период закончился" : `[^`]+`\}/;
  const newTitle = '{proDaysLeft === 0 ? "Тариф Pro заканчивается сегодня" : `Тариф Pro заканчивается через ${proDaysLeft} ${proDaysLeft === 1 ? "день" : (proDaysLeft ?? 0) < 5 ? "дня" : "дней"}`}';

  if (oldTitleRegex.test(s)) {
    s = s.replace(oldTitleRegex, newTitle);
    changed = true;
  }

  if (changed) {
    write(target, s, had);
    console.log('✓ DashboardPage.tsx: плашка Pro за 3 дня + фикс ссылки');
  } else {
    console.log('⏭ DashboardPage.tsx: изменений не найдено');
  }
}

// ─────────────────────────────────────────────────────────────
// 3. NavBar.tsx — TariffStatusStrip + чуть выше
// ─────────────────────────────────────────────────────────────
{
  const target = 'frontend/src/components/NavBar.tsx';
  let raw = read(target);
  const had = /\r\n/.test(raw);
  let s = raw.replace(/\r\n/g, '\n');
  let changed = false;

  // 3.1 импорт
  if (!s.includes('TariffStatusStrip')) {
    s = s.replace(
      'import NotificationBell from "./NotificationBell";',
      'import NotificationBell from "./NotificationBell";\nimport TariffStatusStrip from "./TariffStatusStrip";'
    );
    changed = true;
  }

  // 3.2 вставка после {guestBanner} в обоих branches
  const insertAfterGuestBanner = /(\{guestBanner\}\s*)(<div className="max-w-7xl[^"]*">)/g;
  if (!s.includes('<TariffStatusStrip />')) {
    s = s.replace(
      insertAfterGuestBanner,
      '$1{(!isGuest || emailAttached) && !isDemo && <TariffStatusStrip />}\n      $2'
    );
    changed = true;
  }

  // 3.3 чуть увеличиваем высоту (padding)
  const adminRow = '<div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">';
  if (s.includes(adminRow)) {
    s = s.replace(adminRow, '<div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">');
    changed = true;
  }
  const nonAdminRow = '<div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 flex-wrap sm:flex-nowrap">';
  if (s.includes(nonAdminRow)) {
    s = s.replace(nonAdminRow, '<div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-4 flex items-center justify-between gap-2 sm:gap-4 flex-wrap sm:flex-nowrap">');
    changed = true;
  }

  if (changed) {
    write(target, s, had);
    console.log('✓ NavBar.tsx: TariffStatusStrip вставлен + высота увеличена');
  } else {
    console.log('⏭ NavBar.tsx: изменений не найдено');
  }
}

console.log('\nГотово. Пересоберите фронтенд (npm run build во frontend).');