// frontend/src/lib/prodCalendar.js
// Единый источник данных для производственного календаря

const STATUTORY_HOLIDAYS = [
  "01-01", "01-02", "01-03", "01-04", "01-05", "01-06", "01-07", "01-08",
  "02-23", "03-08", "05-01", "05-09", "06-12", "11-04"
];

// Переносы новогодних праздников и праздников, выпавших на выходные
const NEW_YEAR_TRANSFERS = {
  2026: ["2026-01-09", "2026-12-31"],
  2027: ["2027-05-03", "2027-05-10", "2027-06-14", "2027-11-05", "2027-12-31"]
};

const iso = (d) => d.toISOString().slice(0, 10);

export function getHolidays(year) {
  const transfers = NEW_YEAR_TRANSFERS[year];
  if (!transfers) return [];

  const holidays = new Set(STATUTORY_HOLIDAYS.map(md => `${year}-${md}`));
  const off = new Set(holidays);

  // Обычные праздники (кроме новогодних), выпавшие на выходные, переносятся на следующий рабочий день
  for (const h of holidays) {
    if (h.slice(5, 7) === "01" && Number(h.slice(8)) <= 8) continue;
    const d = new Date(h + "T00:00:00Z");
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      let cur = d;
      while (cur.getUTCDay() === 0 || cur.getUTCDay() === 6 || holidays.has(iso(cur))) {
        cur = new Date(cur.getTime() + 86400000);
      }
      off.add(iso(cur));
    }
  }

  transfers.forEach(t => off.add(t));
  return Array.from(off);
}

export function getWorkdays(year, month) {
  if (!NEW_YEAR_TRANSFERS[year]) return null;

  const off = new Set(getHolidays(year));
  let workDays = 0;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 1; i <= daysInMonth; i++) {
    const d = new Date(Date.UTC(year, month, i));
    const dow = d.getUTCDay();
    
    // Пропускаем субботы и воскресенья
    if (dow === 0 || dow === 6) continue;
    // Пропускаем праздники
    if (off.has(iso(d))) continue;
    
    workDays++;
  }
  return workDays;
}

export function getNorm(year, month, weekHours = 40) {
  if (!NEW_YEAR_TRANSFERS[year]) return null;

  const statutory = new Set(STATUTORY_HOLIDAYS.map(md => `${year}-${md}`));
  const off = new Set(getHolidays(year));
  
  // Если это декабрь, нужно учесть праздники следующего года (например, 1 января)
  if (month === 11) {
    const nextYear = year + 1;
    if (NEW_YEAR_TRANSFERS[nextYear]) {
      STATUTORY_HOLIDAYS.forEach(md => statutory.add(`${nextYear}-${md}`));
      getHolidays(nextYear).forEach(d => off.add(d));
    }
  }

  const perDay = weekHours / 5;

  // Сокращённые дни: первый будний день перед праздником.
  // Пропускаем только сб/вс. Если он сам — перенесённый выходной
  // или праздник, сокращение сгорает (пример: 31 декабря).
  const shortened = new Set();
  for (const h of statutory) {
    let cur = new Date(h + "T00:00:00Z");
    cur.setUTCDate(cur.getUTCDate() - 1);
    while (cur.getUTCDay() === 0 || cur.getUTCDay() === 6) {
      cur.setUTCDate(cur.getUTCDate() - 1);
    }
    const s = iso(cur);
    if (off.has(s) || statutory.has(s)) continue; // сгорело
    if (cur.getUTCFullYear() === year) shortened.add(s);
  }

  let total = 0;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let i = 1; i <= daysInMonth; i++) {
    const d = new Date(Date.UTC(year, month, i));
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    if (off.has(iso(d))) continue;
    total += shortened.has(iso(d)) ? perDay - 1 : perDay;
  }
  return Math.round(total * 10) / 10;
}
