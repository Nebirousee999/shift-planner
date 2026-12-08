import type { AxiosAdapter, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import { GUEST_SEED } from "../lib/guestSeed";

// Инициализация базы
const initDb = () => {
  const dbStr = localStorage.getItem("guest_db");
  let needsUpdate = !dbStr || localStorage.getItem("guest_db_version") !== "17";

  if (!needsUpdate && dbStr) {
    try {
      const db = JSON.parse(dbStr);
      const todayStr = new Date().toISOString().slice(0, 10);
      const hasCurrent = db.weeks?.some((w: any) => {
        const start = new Date(w.weekStartDate + "T00:00:00Z");
        const end = new Date(start);
        end.setUTCDate(end.getUTCDate() + 6);
        return todayStr >= w.weekStartDate && todayStr <= end.toISOString().slice(0, 10);
      });
      if (!hasCurrent) needsUpdate = true;
    } catch { needsUpdate = true; }
  }

  if (needsUpdate) {
    localStorage.setItem("guest_db_version", "17");
    localStorage.setItem("guest_db", JSON.stringify({
      weeks: GUEST_SEED.weeks,
      users: GUEST_SEED.employees,
      templates: GUEST_SEED.templates,
      locations: GUEST_SEED.locations,
      areas: GUEST_SEED.areas,
      positions: GUEST_SEED.positions,
      sickLeaves: buildSick(),
    }));
  }
};

const getDb = () => JSON.parse(localStorage.getItem("guest_db") || "{}");
const saveDb = (db: any) => localStorage.setItem("guest_db", JSON.stringify(db));

// ─── ПОМОЩНИКИ: ОТПУСКА И БОЛЬНИЧНЫЕ ───
const addDaysStr = (dateStr: string, n: number) => {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const buildVacations = () => {
  const y = new Date().getFullYear();
  const mk = (m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return [
    // Один запрос на согласование, два уже утверждённых
    { id: "v-demo-1", userId: "gu2", userName: "Мария Иванова", userColor: "#ef4444", startDate: mk(12, 14), endDate: mk(12, 31), days: 18, status: "PENDING", comment: null, previousStartDate: null, previousEndDate: null, previousComment: null, reviewedBy: null, reviewedAt: null, createdAt: new Date().toISOString() },
    { id: "v-demo-2", userId: "gu5", userName: "Сергей Волков", userColor: "#10b981", startDate: mk(12, 21), endDate: mk(12, 31), days: 11, status: "APPROVED", comment: null, previousStartDate: null, previousEndDate: null, previousComment: null, reviewedBy: null, reviewedAt: null, createdAt: new Date().toISOString() },
    { id: "v-demo-3", userId: "gu8", userName: "Ольга Новикова", userColor: "#6366f1", startDate: mk(12, 21), endDate: mk(12, 31), days: 11, status: "APPROVED", comment: null, previousStartDate: null, previousEndDate: null, previousComment: null, reviewedBy: null, reviewedAt: null, createdAt: new Date().toISOString() },
  ];
};

const buildSick = () => {
  const today = new Date().toISOString().slice(0, 10);
  const end = addDaysStr(today, 5);
  return [
    { id: "sl-demo-1", userId: "gu3", userName: "Дмитрий Петров", userColor: "#8b5cf6", startDate: today, endDate: end, days: 6, status: "APPROVED" },
    { id: "sl-demo-2", userId: "gu9", userName: "Павел Зайцев", userColor: "#84cc16", startDate: today, endDate: end, days: 6, status: "APPROVED" },
  ];
};

// Пересобираем отпуска заново на каждый запрос: единственный источник
// правды по решениям — localStorage["guest_vacation_decisions"].
const applyAbsences = (db: any) => {
  const vacations = buildVacations();
  if (!db.sickLeaves) {
    db.sickLeaves = buildSick();
    saveDb(db);
  }
  const sick = db.sickLeaves;

  const decisions = JSON.parse(localStorage.getItem("guest_vacation_decisions") || "{}");
  db.vacations = vacations.map((v) => ({ ...v, status: decisions[v.id] || v.status }));

  // Смены не должны существовать в окнах отпуска и больничных
  let mutated = false;
  for (const w of db.weeks || []) {
    const before = (w.shifts || []).length;
    w.shifts = (w.shifts || []).filter((s: any) => {
      const d = String(s.shiftDate).slice(0, 10);
      if (vacations.some((v: any) => s.userId === v.userId && d >= v.startDate && d <= v.endDate)) return false;
      if (sick.some((sl: any) => s.userId === sl.userId && d >= sl.startDate && d <= sl.endDate)) return false;
      return true;
    });
    if ((w.shifts || []).length !== before) mutated = true;
  }
  if (mutated) saveDb(db);

  return { vacations: db.vacations, sick };
};

export const guestAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  initDb();
  const db = getDb();

  // Применяем отсутствия (вырезка смен, статусы отпусков)
  const { vacations: guestVacations, sick: guestSick } = applyAbsences(db);

  const url = config.url || "";
  const method = (config.method || "get").toLowerCase();

  let data: any = null;
  let status = 200;

  // ─── СЧЕТЧИКИ ───
  if (url.includes("count") && method === "get") {
    if (url.includes("/notifications/unread/count")) {
      const unread =
        (localStorage.getItem("guest_scr_approved") === "true" ? 0 : 1) +
        (localStorage.getItem("guest_timeoff_approved") === "true" ? 0 : 1) +
        guestVacations.filter((v: any) => v.status === "PENDING").length;
      data = { count: unread };
    } else if (url.includes("/shift-change-requests/incoming/count")) {
      data = { count: localStorage.getItem("guest_scr_approved") === "true" ? 0 : 1 };
    } else if (url.includes("/time-off/pending/count")) {
      data = { count: localStorage.getItem("guest_timeoff_approved") === "true" ? 0 : 1 };
    } else if (url.includes("/vacations/pending/count")) {
      data = { count: guestVacations.filter((v: any) => v.status === "PENDING").length };
    } else {
      data = { count: 0 };
    }
    return { data, status: 200, statusText: "OK", headers: {}, config };
  }

  // === СОЗДАНИЕ ГОСТЕВОЙ СЕССИИ ===
  if (url.includes("/auth/guest-seed") && method === "post") {
    data = { token: "guest-mock", user: GUEST_SEED.me };
  }
  // === ДАШБОРД ===
  else if (url.includes("/dashboard") && method === "get") {
    const todayStr = new Date().toLocaleDateString("en-CA");
    let weeks = (db.weeks && db.weeks.length > 0) ? db.weeks : GUEST_SEED.weeks;

    let currentWeek = weeks.find((w: any) => {
      if (!w.weekStartDate) return false;
      const start = new Date(w.weekStartDate + "T00:00:00Z");
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      return todayStr >= w.weekStartDate && todayStr <= end.toISOString().slice(0, 10);
    });
    if (!currentWeek) {
      currentWeek = weeks[6] || weeks[0] || null;
    }

    const users = db.users || GUEST_SEED.employees;
    const templates = db.templates || GUEST_SEED.templates;

    const enrich = (s: any) => {
      const start = new Date(`${s.shiftDate}T${s.startTime || "00:00"}:00`);
      const end = new Date(`${s.shiftDate}T${s.endTime || "00:00"}:00`);
      if ((s.endTime || "00:00") <= (s.startTime || "00:00")) end.setDate(end.getDate() + 1);
      const now = new Date();
      return {
        ...s,
        startTime: s.startTime || "00:00",
        endTime: s.endTime || "00:00",
        user: users.find((u: any) => u.id === s.userId) || null,
        template: templates.find((t: any) => t.id === s.templateId) || null,
        status: now >= start && now <= end ? "ACTIVE" : (s.status || "SCHEDULED"),
        latenessMinutes: s.latenessMinutes ?? null,
      };
    };

    const safeShifts = currentWeek ? (currentWeek.shifts || []).map((s: any) => enrich(s)) : [];
    const todayShifts = safeShifts.filter((s: any) => s.shiftDate === todayStr);

    data = {
      currentWeek: currentWeek ? { ...currentWeek, shifts: safeShifts } : null,
      weekTimeEntries: [],
      users,
      userCount: users.length,
      todayShifts,
      monthlyHours: 0,
    };
  }
  // === ПРОФИЛЬ (me) ===
  else if (url.endsWith("/me") && method === "get") {
    data = GUEST_SEED.me;
  }
  // === ДОКУМЕНТЫ ===
  else if (url.includes("/documents/templates") && method === "get") {
    data = [
      { id: "order_safety_responsible", title: "Приказ о назначении ответственного за охрану труда", category: "Приказы", description: "Назначает сотрудника ответственным за охрану труда.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "orderNumber", label: "Номер приказа", type: "text", required: true, defaultValue: "1" }, { name: "orderDate", label: "Дата приказа", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "responsibleName", label: "ФИО ответственного", type: "employee_select", required: true }, { name: "responsiblePosition", label: "Должность ответственного", type: "text", required: true, defaultValue: "менеджер" } ] },
      { id: "order_fire_safety", title: "Приказ о назначении ответственного за пожарную безопасность", category: "Приказы", description: "Назначает ответственного за пожарную безопасность.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "orderNumber", label: "Номер приказа", type: "text", required: true, defaultValue: "2" }, { name: "orderDate", label: "Дата приказа", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "responsibleName", label: "ФИО ответственного", type: "employee_select", required: true }, { name: "responsiblePosition", label: "Должность ответственного", type: "text", required: true, defaultValue: "администратор" } ] },
      { id: "order_hire", title: "Приказ о приёме на работу", category: "Приказы", description: "Оформляет приём сотрудника на работу.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "orderNumber", label: "Номер приказа", type: "text", required: true, defaultValue: "1-к" }, { name: "orderDate", label: "Дата приказа", type: "date", required: true }, { name: "employeeName", label: "Сотрудник", type: "employee_select", required: true }, { name: "position", label: "Должность", type: "text", required: true, defaultValue: "продавец" }, { name: "salary", label: "Оклад (₽/мес)", type: "text", required: true, placeholder: "50000" }, { name: "startDate", label: "Дата начала работы", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true } ] },
      { id: "order_vacation_schedule_table", title: "График отпусков с приказом об утверждении", category: "Приказы", description: "Готовый документ по ст. 123 ТК РФ.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "orderNumber", label: "Номер приказа", type: "text", required: true, defaultValue: "3" }, { name: "year", label: "Год", type: "text", required: true, defaultValue: String(new Date().getFullYear()) }, { name: "approveDate", label: "Дата утверждения", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true } ] },
      { id: "instruction_safety", title: "Инструкция по охране труда", category: "Инструкции", description: "Типовая инструкция по охране труда.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "position", label: "Должность", type: "text", required: true, defaultValue: "продавец" }, { name: "instructionNumber", label: "Номер инструкции", type: "text", required: true, defaultValue: "1" }, { name: "approveDate", label: "Дата утверждения", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "hazards", label: "Основные опасности", type: "textarea", required: true, defaultValue: "Электрический ток\nСкользкие полы\nОстрые предметы" }, { name: "requirements", label: "Требования перед началом работы", type: "textarea", required: true, defaultValue: "Надеть спецодежду\nПроверить оборудование" } ] },
      { id: "journal_briefing", title: "Журнал регистрации инструктажей", category: "Журналы", description: "Таблица для ведения учёта инструктажей.", landscape: true, fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "year", label: "Год", type: "text", required: true, defaultValue: String(new Date().getFullYear()) }, { name: "responsible", label: "Ответственный за инструктаж", type: "employee_select", required: true }, { name: "employees", label: "Сотрудники для журнала", type: "employee_multi_select", required: true } ] },
      { id: "contract_employment", title: "Трудовой договор", category: "Договоры", description: "Стандартный трудовой договор.", notStored: true, fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "orgInn", label: "ИНН организации", type: "text", required: true, placeholder: "7701234567" }, { name: "orgAddress", label: "Юридический адрес", type: "text", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "contractNumber", label: "Номер договора", type: "text", required: true, defaultValue: "1" }, { name: "contractDate", label: "Дата договора", type: "date", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "employeeName", label: "Сотрудник", type: "employee_select", required: true }, { name: "employeePassport", label: "Паспорт", type: "text", required: true, placeholder: "4501 123456" }, { name: "employeeAddress", label: "Адрес регистрации", type: "text", required: true }, { name: "position", label: "Должность", type: "text", required: true }, { name: "salary", label: "Оклад (₽/мес)", type: "text", required: true }, { name: "startDate", label: "Дата начала работы", type: "date", required: true }, { name: "probation", label: "Испытательный срок", type: "text", required: true, defaultValue: "3" } ] },
      { id: "consent_personal_data", title: "Согласие на обработку персональных данных", category: "Согласия", description: "Согласие сотрудника на обработку ПДн.", notStored: true, fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "orgAddress", label: "Адрес организации", type: "text", required: true }, { name: "personName", label: "Сотрудник", type: "employee_select", required: true }, { name: "personPassport", label: "Паспорт", type: "text", required: true }, { name: "personAddress", label: "Адрес регистрации", type: "text", required: true }, { name: "consentDate", label: "Дата подписания", type: "date", required: true } ] },
      { id: "rules_internal", title: "Правила внутреннего трудового распорядка", category: "Правила", description: "Локальный нормативный акт.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "city", label: "Город", type: "text", required: true, defaultValue: "Москва" }, { name: "approveDate", label: "Дата утверждения", type: "date", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "workStart", label: "Начало рабочего дня", type: "text", required: true, defaultValue: "09:00" }, { name: "workEnd", label: "Конец рабочего дня", type: "text", required: true, defaultValue: "18:00" }, { name: "lunchStart", label: "Начало обеда", type: "text", required: true, defaultValue: "13:00" }, { name: "lunchEnd", label: "Конец обеда", type: "text", required: true, defaultValue: "14:00" }, { name: "weekendDays", label: "Выходные дни", type: "text", required: true, defaultValue: "суббота, воскресенье" } ] },
      { id: "application_vacation", title: "Заявление на отпуск", category: "Заявления", description: "Заявление на ежегодный оплачиваемый отпуск.", fields: [ { name: "orgName", label: "Название организации", type: "text", required: true }, { name: "directorName", label: "ФИО директора", type: "text", required: true }, { name: "employeeName", label: "Сотрудник", type: "employee_select", required: true }, { name: "position", label: "Должность", type: "text", required: true }, { name: "startDate", label: "Отпуск с", type: "date", required: true }, { name: "endDate", label: "Отпуск по", type: "date", required: true }, { name: "applyDate", label: "Дата заявления", type: "date", required: true } ] },
    ];
  }
  else if (url.endsWith("/documents") && method === "get") {
    data = [];
  }
  // === ШАБЛОНЫ СМЕН ===
  else if ((url.includes("/templates") || url.includes("/shift-templates")) && method === "get") {
    data = db.templates || GUEST_SEED.templates;
  }
  else if ((url.includes("/templates") || url.includes("/shift-templates")) && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const newTemplate = { id: "gt" + Date.now(), ...payload };
    if (!db.templates) db.templates = [];
    db.templates.push(newTemplate);
    saveDb(db);
    data = newTemplate;
  }
  else if ((url.includes("/templates/") || url.includes("/shift-templates/")) && (method === "patch" || method === "put")) {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    if (!db.templates) db.templates = [];
    const idx = db.templates.findIndex((t: any) => t.id === id);
    if (idx !== -1) {
      db.templates[idx] = { ...db.templates[idx], ...payload };
      saveDb(db);
      data = db.templates[idx];
    } else {
      data = { ok: true };
    }
  }
  else if ((url.includes("/templates/") || url.includes("/shift-templates/")) && method === "delete") {
    const id = url.split("/").pop();
    if (!db.templates) db.templates = [];
    db.templates = db.templates.filter((t: any) => t.id !== id);
    saveDb(db);
    data = { ok: true };
  }
  // === ДОЛЖНОСТИ ===
  else if (url.includes("/positions") && method === "get") {
    data = db.positions || GUEST_SEED.positions || [];
  }
  else if (url.includes("/positions") && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const newPos = { id: "pos" + Date.now(), ...payload };
    if (!db.positions) db.positions = [];
    db.positions.push(newPos);
    saveDb(db);
    data = newPos;
  }
  else if (url.includes("/positions/") && (method === "patch" || method === "put")) {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    if (!db.positions) db.positions = [];
    const idx = db.positions.findIndex((p: any) => p.id === id);
    if (idx !== -1) {
      db.positions[idx] = { ...db.positions[idx], ...payload };
      saveDb(db);
      data = db.positions[idx];
    } else {
      data = { ok: true };
    }
  }
  else if (url.includes("/positions/") && method === "delete") {
    const id = url.split("/").pop();
    if (!db.positions) db.positions = [];
    db.positions = db.positions.filter((p: any) => p.id !== id);
    saveDb(db);
    data = { ok: true };
  }
  // === ЛОКАЦИИ (зоны) ===
  else if (url.includes("/areas") && method === "get") {
    data = db.areas || GUEST_SEED.areas || [];
  }
  else if (url.includes("/areas/copy") && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const { areaIds, targetLocationId } = payload;
    if (!db.areas) db.areas = [];
    let copied = 0;
    let skipped = 0;
    for (const id of areaIds) {
      const src = db.areas.find((a: any) => a.id === id);
      if (src) {
        const exists = db.areas.some((a: any) => a.name === src.name && a.locationId === targetLocationId);
        if (exists) skipped++;
        else {
          db.areas.push({ ...src, id: "area" + Date.now() + Math.random(), locationId: targetLocationId });
          copied++;
        }
      }
    }
    saveDb(db);
    data = { copied, skipped };
  }
  else if (url.includes("/areas") && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const newArea = { id: "area" + Date.now(), orgId: "gorg", ...payload };
    if (!db.areas) db.areas = [];
    db.areas.push(newArea);
    saveDb(db);
    data = newArea;
  }
  else if (url.includes("/areas/") && (method === "patch" || method === "put")) {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    if (!db.areas) db.areas = [];
    const idx = db.areas.findIndex((a: any) => a.id === id);
    if (idx !== -1) {
      db.areas[idx] = { ...db.areas[idx], ...payload };
      saveDb(db);
      data = db.areas[idx];
    } else {
      data = { ok: true };
    }
  }
  else if (url.includes("/areas/") && method === "delete") {
    const id = url.split("/").pop();
    if (!db.areas) db.areas = [];
    db.areas = db.areas.filter((a: any) => a.id !== id);
    saveDb(db);
    data = { ok: true };
  }
  // 1. Получение недели
  else if ((url.includes("/weeks") || url.includes("/schedule-weeks")) && method === "get") {
    const cleanUrl = url.split("?")[0];
    const parts = cleanUrl.split("/");
    const isDetail = parts.length > 2 && parts[2] !== "";
    if (isDetail) {
      const weekId = parts[2];
      if (weekId === "current" || weekId === "current-week") {
        const todayStr = new Date().toISOString().slice(0, 10);
        data = db.weeks.find((w: any) => {
          const start = new Date(w.weekStartDate + "T00:00:00Z");
          const end = new Date(start);
          end.setUTCDate(end.getUTCDate() + 6);
          return todayStr >= w.weekStartDate && todayStr <= end.toISOString().slice(0, 10);
        }) || db.weeks[0];
      } else {
        data = db.weeks.find((w: any) => w.id === weekId) || db.weeks[0];
      }
    } else {
      data = db.weeks;
    }
  }
  // 2. Публикация недели
  else if (url.includes("/publish") && method === "post") {
    const parts = url.split("?")[0].split("/");
    const id = parts.length > 2 ? parts[parts.length - 2] : null;
    if (id) {
      const week = db.weeks.find((w: any) => w.id === id);
      if (week) week.status = "PUBLISHED";
    } else {
      db.weeks[0].status = "PUBLISHED";
    }
    saveDb(db);
    data = { ok: true };
  }
  // Моки для проверок
  else if (url.includes("/check-overlap") && method === "get") {
    data = { overlaps: false, conflicting: [] };
  }
  else if (url.includes("/check-limits") && method === "get") {
    data = { exceeds: false, currentHours: 0, totalHours: 0, limit: 40 };
  }
  // 3. Добавление смены
  else if ((url.includes("/shifts") || url.includes("/scheduled-shifts")) && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const targetWeek = db.weeks.find((w: any) => w.id === payload.weekId) || db.weeks[0];
    if (!targetWeek.shifts) targetWeek.shifts = [];
    targetWeek.shifts.push({ ...payload, id: "shift-" + Date.now() });
    saveDb(db);
    data = { ok: true };
  }
  // 4. Удаление смены
  else if ((url.includes("/shifts/") || url.includes("/scheduled-shifts/")) && method === "delete") {
    const id = url.split("/").pop();
    for (const w of db.weeks) {
      w.shifts = (w.shifts || []).filter((s: any) => s.id !== id);
    }
    saveDb(db);
    data = { ok: true };
  }
  // 4.1 Обновление смены (дисциплина, время, сотрудник)
  else if ((url.includes("/shifts/") || url.includes("/scheduled-shifts/")) && (method === "patch" || method === "put")) {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    let updatedShift = null;
    for (const w of db.weeks) {
      const shift = (w.shifts || []).find((s: any) => s.id === id);
      if (shift) {
        Object.assign(shift, payload);
        updatedShift = shift;
        break;
      }
    }
    saveDb(db);
    data = updatedShift || { ok: true };
  }
  // Мок для привязки почты
  else if (url.includes("/auth/update-email") && method === "post") {
    data = { ok: true };
  }
  // 5. Получение списка сотрудников
  else if (url.includes("/users") && method === "get") {
    data = db.users;
  }
  // 5.0. Коллеги
  else if (url.includes("/colleagues") && method === "get") {
    data = (db.users || GUEST_SEED.employees).map((u: any) => ({
      id: u.id,
      name: u.name,
      email: u.email || "",
      position: u.position || null,
    }));
  }
  // 5.1 Создание пользователя
  else if (url.includes("/users") && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const newUser = {
      id: "gu" + Date.now(),
      name: payload.name || "Новый сотрудник",
      email: payload.email || `demo_${Date.now()}@guest.ru`,
      phone: payload.phone || null,
      role: payload.role || "EMPLOYEE",
      position: payload.position || null,
      hourlyRate: payload.hourlyRate || null,
      createdAt: new Date().toISOString(),
      locationIds: payload.locationIds && payload.locationIds.length > 0 ? payload.locationIds : ["gloc1"],
      areaIds: payload.areaIds || [],
      paymentType: payload.paymentType || "HOURLY",
      employmentType: payload.employmentType || "SHTAT",
      color: payload.color || "#3B82F6",
      tempPassword: "123456",
      isTempPasswordSent: false
    };
    if (!db.users) db.users = [];
    db.users.push(newUser);
    saveDb(db);
    data = { user: newUser, tempPassword: "123456" };
  }
  // 5.2 Обновление пользователя
  else if (url.includes("/users/") && method === "patch") {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    if (!db.users) db.users = [];
    const idx = db.users.findIndex((u: any) => u.id === id);
    if (idx !== -1) {
      db.users[idx] = { ...db.users[idx], ...payload };
      saveDb(db);
      data = db.users[idx];
    } else {
      data = { ok: true };
    }
  }
  // 5.3 Удаление пользователя
  else if (url.includes("/users/") && method === "delete") {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    if (!db.users) db.users = [];
    db.users = db.users.filter((u: any) => u.id !== id);
    saveDb(db);
    data = { ok: true };
  }
  // 7. Получение локаций
  else if (url.includes("/locations") && method === "get") {
    data = db.locations;
  }
  // === ОТПУСКА: подветки ВАЖНО выше общего GET /vacations ===
  else if (url.includes("/vacations/check") && method === "get") {
    const q = new URL(url, "http://localhost").searchParams;
    const userId = q.get("userId");
    const date = q.get("date");
    const vac = guestVacations.find((v: any) =>
      v.userId === userId && v.status === "APPROVED" &&
      date !== null && date >= v.startDate && date <= v.endDate
    ) || null;
    data = { onVacation: !!vac, vacation: vac };
  }
  else if (url.includes("/vacations/pending") && method === "get") {
    data = guestVacations.filter((v: any) => v.status === "PENDING");
  }
  else if (url.includes("/vacations/mine") && method === "get") {
    data = guestVacations;
  }
  else if (url.includes("/vacations") && method === "get") {
    data = guestVacations;
  }
  // === ОТПУСКА: решение по заявке (id — сегмент ПЕРЕД approve/reject) ===
  else if (url.includes("/vacations/") && (url.includes("/approve") || url.includes("/reject"))) {
    const seg = url.split("?")[0].split("/").filter(Boolean);
    const actionIdx = seg.indexOf("approve") !== -1 ? seg.indexOf("approve") : seg.indexOf("reject");
    const id = actionIdx > 0 ? seg[actionIdx - 1] : "";
    const decisions = JSON.parse(localStorage.getItem("guest_vacation_decisions") || "{}");
    decisions[id] = url.includes("/approve") ? "APPROVED" : "REJECTED";
    localStorage.setItem("guest_vacation_decisions", JSON.stringify(decisions));
    data = { ok: true };
  }
  // === ЗАПРОСЫ (Отгулы) ===
  else if (url.includes("/time-off") && method === "get" && !url.includes("count")) {
    if (localStorage.getItem("guest_timeoff_approved") === "true") {
      data = [];
    } else {
      const todayStr = new Date().toISOString().slice(0, 10);
      
      // 1. Ищем любую будущую смену Елены
      let shift = (db.weeks || []).flatMap((w: any) => w.shifts || []).find((s: any) =>
        s.userId === "gu4" && String(s.shiftDate).slice(0, 10) > todayStr
      );

      // 2. Если будущей смены нет — создаем её динамически на завтра
      if (!shift) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = tomorrow.toISOString().slice(0, 10);
        
        shift = {
          id: "gshift-timeoff-demo",
          userId: "gu4",
          shiftDate: tomorrowStr,
          startTime: "10:00",
          endTime: "22:00",
          templateId: "gt4",
          status: "SCHEDULED"
        };

        // Добавляем смену в базу, чтобы она отобразилась в календаре
        if (db.weeks && db.weeks.length > 0) {
          const targetWeek = db.weeks.find((w: any) => {
            const start = new Date(w.weekStartDate + "T00:00:00Z");
            const end = new Date(start);
            end.setUTCDate(end.getUTCDate() + 6);
            return tomorrowStr >= w.weekStartDate && tomorrowStr <= end.toISOString().slice(0, 10);
          }) || db.weeks[0];
          
          if (targetWeek) {
            if (!targetWeek.shifts) targetWeek.shifts = [];
            targetWeek.shifts.push(shift);
            saveDb(db);
          }
        }
      }

      data = [
        {
          id: "to-demo-1",
          userId: "gu4",
          shiftId: shift.id,
          date: String(shift.shiftDate).slice(0, 10),
          status: "PENDING",
          userName: "Елена Козлова",
          userColor: "#f59e0b",
          comment: "Семейные обстоятельства, прошу перенести смену."
        }
      ];
    }
  }
  else if (url.includes("/shift-change-requests/incoming") && method === "get" && !url.includes("count")) {
    if (localStorage.getItem("guest_scr_approved") === "true") {
      data = [];
    } else {
      const week = db.weeks[6] || db.weeks[0];
      const shifts = week.shifts || [];
      const shift = shifts.find((s: any) => s.userId === "gu6") || { id: "gshift-2", shiftDate: week.weekStartDate, startTime: "08:00", endTime: "16:00" };

      data = [
        {
          id: "scr-demo-1",
          kind: "UPDATE",
          shiftId: shift.id,
          weekId: week.id,
          templateId: shift.templateId || null,
          requestedBy: "gu6",
          targetUserId: "gu6",
          oldShiftDate: String(shift.shiftDate).slice(0, 10),
          oldStartTime: "08:00",
          oldEndTime: "16:00",
          oldUserId: "gu6",
          newShiftDate: String(shift.shiftDate).slice(0, 10),
          newStartTime: "08:00",
          newEndTime: "14:00",
          comment: "Прошу изменить время смены",
          status: "PENDING",
          requestedByName: "Анна Соколова",
          targetUserName: "Анна Соколова",
          oldUserName: "Анна Соколова",
          newUserName: "Анна Соколова",
          createdAt: new Date().toISOString()
        }
      ];
    }
  }
  else if (url.includes("/notifications") && method === "get" && !url.includes("update")) {
    const notifs = [];
    if (localStorage.getItem("guest_scr_approved") !== "true") {
      notifs.push({ id: "n-demo-2", title: "Запрос на изменение смены", message: "Анна Соколова просит 08:00-14:00", requiresAction: true, relatedType: "shift_change_request", relatedId: "scr-demo-1", acknowledgedAt: null, createdAt: new Date().toISOString(), payload: {} });
    }
    if (localStorage.getItem("guest_timeoff_approved") !== "true") {
      notifs.push({ id: "n-demo-1", title: "Запрос на отгул", message: "Елена Козлова просит отгул", requiresAction: true, relatedType: "time_off_request", relatedId: "to-demo-1", acknowledgedAt: null, createdAt: new Date().toISOString(), payload: {} });
    }
    for (const v of guestVacations) {
      if (v.status === "PENDING") {
        notifs.push({ id: "n-" + v.id, title: "Запрос на отпуск", message: `${v.userName} просит отпуск с ${v.startDate} по ${v.endDate}`, requiresAction: true, relatedType: "vacation_request", relatedId: v.id, acknowledgedAt: null, createdAt: new Date().toISOString(), payload: {} });
      }
    }
    data = notifs;
  }
  // Одобрение / отклонение
  else if (url.includes("/shift-change-requests/") && url.includes("/approve") && method === "post") {
    localStorage.setItem("guest_scr_approved", "true");
    const week = db.weeks.find((w: any) => w.id === "guest-week-7") || db.weeks[6];
    const annaShift = week?.shifts?.find((s: any) => s.userId === "gu6");
    if (annaShift) {
      annaShift.startTime = "08:00";
      annaShift.endTime = "14:00";
      saveDb(db);
    }
    data = { ok: true };
  }
  else if (url.includes("/shift-change-requests/") && url.includes("/reject") && method === "post") {
    localStorage.setItem("guest_scr_approved", "true");
    data = { ok: true };
  }
  else if (url.includes("/time-off/") && (url.includes("/approve") || url.includes("/reject"))) {
    localStorage.setItem("guest_timeoff_approved", "true");
    data = { ok: true };
  }
  // === БОЛЬНИЧНЫЕ ===
  else if (url.includes("/sick-leaves") && method === "get") {
    data = db.sickLeaves || guestSick;
  }
  else if (url.includes("/sick-leaves") && method === "post") {
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    const newSick = { id: "sl" + Date.now(), ...payload, status: payload.status || "APPROVED" };
    if (!db.sickLeaves) db.sickLeaves = [];
    db.sickLeaves.push(newSick);
    saveDb(db);
    data = newSick;
  }
  else if (url.includes("/sick-leaves/") && (method === "patch" || method === "put")) {
    const parts = url.split("?")[0].split("/");
    const id = parts[parts.length - 1];
    const payload = typeof config.data === "string" ? JSON.parse(config.data || "{}") : (config.data || {});
    if (!db.sickLeaves) db.sickLeaves = [];
    const idx = db.sickLeaves.findIndex((s: any) => s.id === id);
    if (idx !== -1) {
      db.sickLeaves[idx] = { ...db.sickLeaves[idx], ...payload };
      saveDb(db);
      data = db.sickLeaves[idx];
    } else {
      data = { ok: true };
    }
  }
  else if (url.includes("/sick-leaves/") && method === "delete") {
    const id = url.split("/").pop();
    if (!db.sickLeaves) db.sickLeaves = [];
    db.sickLeaves = db.sickLeaves.filter((s: any) => s.id !== id);
    saveDb(db);
    data = { ok: true };
  }
  else if (url.includes("/swaps") && method === "get" && !url.includes("count")) {
    data = [];
  }
  else if (url.includes("/analytics") && method === "get") {
    data = { totalHours: 120, totalCost: 50000, shiftsCount: 30, chartData: [] };
  }
  else if (url.includes("/history") && method === "get") {
    data = [
      { id: "h1", action: "PUBLISH_WEEK", createdAt: new Date().toISOString(), userName: "Алексей Смирнов" }
    ];
  }
  // Заглушка для Табеля
  else if (url.includes("/timesheet")) {
    const urlObj = new URL(url, "http://localhost");
    const qYear = Number(urlObj.searchParams.get("year")) || new Date().getFullYear();
    const qMonth = Number(urlObj.searchParams.get("month")) || new Date().getMonth();

    const tsYear = qYear;
    const tsMonth = qMonth + 1;
    const daysInMonth = new Date(tsYear, tsMonth, 0).getDate();

    const allShifts = (db.weeks || []).flatMap((w: any) => w.shifts || []);
    const todayStr = new Date().toISOString().slice(0, 10);

    let totalAttendance = 0;
    let totalHoursFact = 0;
    let totalHoursPlan = 0;
    let totalGrossFact = 0;
    let totalGrossPlan = 0;

    const dbUsers = db.users || GUEST_SEED.employees;

    const users = dbUsers.map((emp: any) => {
      let uHoursFact = 0;
      let uHoursPlan = 0;
      let uAttendance = 0;

      const days = Array.from({ length: daysInMonth }, (_, i) => {
        const d = i + 1;
        const dateStr = `${tsYear}-${String(tsMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const dow = new Date(dateStr + "T00:00:00Z").getUTCDay();
        const isWeekend = dow === 0 || dow === 6;
        const isFuture = dateStr > todayStr;

        // Отпуск и больничный приоритетнее смен
        const onVacation = guestVacations.some((v: any) =>
          v.userId === emp.id && dateStr >= v.startDate && dateStr <= v.endDate
        );
        const onSick = guestSick.some((sl: any) =>
          sl.userId === emp.id && dateStr >= sl.startDate && dateStr <= sl.endDate
        );

        const shift = allShifts.find((s: any) =>
          String(s.userId) === String(emp.id) &&
          String(s.shiftDate).slice(0, 10) === dateStr
        );

        let cell: any = { status: "V" };

        if (onVacation) {
          cell = { status: "OT" };
        } else if (onSick) {
          cell = { status: "B" };
        } else if (shift) {
          const start = String(shift.startTime || "09:00").split(":").map(Number);
          const end = String(shift.endTime || "18:00").split(":").map(Number);
          let mins = (end[0] * 60 + end[1]) - (start[0] * 60 + start[1]);
          if (mins <= 0) mins += 24 * 60;
          const hrs = mins / 60;

          if (shift.isNoShow) {
            cell = { status: "PR" };
          } else if (shift.isUnknownAbsence) {
            cell = { status: "NN" };
          } else if (isFuture) {
            uHoursPlan += hrs;
            cell = { status: null, plannedHours: Math.round(hrs * 10) / 10, templateName: "Смена" };
          } else {
            uHoursFact += hrs;
            uAttendance++;
            cell = { status: "YA", hours: Math.round(hrs * 10) / 10, templateName: "Смена" };
          }
        }

        return { date: dateStr, isWeekend, isFuture, cell };
      });

      const rate = Number(emp.hourlyRate || 0);
      const uGrossFact = uHoursFact * rate;
      const uGrossPlan = uHoursPlan * rate;

      totalAttendance += uAttendance;
      totalHoursFact += uHoursFact;
      totalHoursPlan += uHoursPlan;
      totalGrossFact += uGrossFact;
      totalGrossPlan += uGrossPlan;

      return {
        id: emp.id,
        name: emp.name,
        position: emp.position || "",
        paymentType: emp.paymentType || "HOURLY",
        employmentType: emp.employmentType || "SHTAT",
        days,
        totalHoursFact: Math.round(uHoursFact * 10) / 10,
        totalHoursPlan: Math.round(uHoursPlan * 10) / 10,
        totalPayGrossFact: Math.round(uGrossFact),
        totalPayGrossPlan: Math.round(uGrossPlan),
        totalPayNetFact: Math.round(uGrossFact * 0.87),
        totalPayNetPlan: Math.round(uGrossPlan * 0.87),
        attendanceDays: uAttendance
      };
    });

    data = {
      users,
      daysInMonth,
      totals: {
        attendance: totalAttendance,
        hoursFact: Math.round(totalHoursFact * 10) / 10,
        hoursPlan: Math.round(totalHoursPlan * 10) / 10,
        grossFact: Math.round(totalGrossFact),
        grossPlan: Math.round(totalGrossPlan),
        tax: Math.round(totalGrossFact * 0.13),
        netFact: Math.round(totalGrossFact * 0.87),
        netPlan: Math.round(totalGrossPlan * 0.87)
      },
      taxRate: 13,
      timeTrackingOn: false
    };
  }
  // Для всех остальных GET-запросов
  else if (method === "get") {
    data = [];
  }
  // Для остальных методов
  else {
    data = { ok: true, mock: true };
  }

  return {
    data,
    status,
    statusText: "OK",
    headers: {},
    config,
  };
};
