#!/usr/bin/env node
// Генерирует статичные страницы /grafik-* в frontend/public/ + sitemap.xml
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "frontend", "public");
const DOMAIN = "https://shift-planner.ru";

const now = new Date();
const YEAR = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
const LASTMOD = now.toISOString().slice(0, 10);

// Читаем статьи (slug + дата публикации) для sitemap
const blogDataPath = path.join(here, "..", "frontend", "src", "data", "blogData.ts");
let blogPosts = [];
if (fs.existsSync(blogDataPath)) {
  const blogSrc = fs.readFileSync(blogDataPath, "utf8");
  const slugMatches = [...blogSrc.matchAll(/slug:\s*["']([^"']+)["']/g)];
  blogPosts = slugMatches.map(m => {
    const from = m.index + m[0].length;
    const to = blogSrc.indexOf("slug:", from);
    const block = blogSrc.slice(from, to === -1 ? undefined : to);
    const dateMatch = block.match(/date:\s*["']([^"']+)["']/);
    return { slug: m[1], date: dateMatch ? dateMatch[1] : null };
  });
}
console.log("Found blog posts:", blogPosts.length);

const MONTHS = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const DOW = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

const PATTERNS = [
  { slug: "grafik-2-2", cycle: "2/2", kind: "cycle", work: 2, off: 2, hours: 12,
    name: "График смен 2/2",
    title: "График смен 2/2 на {Y} год — календарь, сколько смен и часов",
    desc: "Предрассчитанный график смен 2/2 на {Y} год: количество смен и часов, календарь на каждый месяц. Откройте калькулятор для расчёта зарплаты и ночных смен.",
    intro: "Два рабочих дня через два выходных — один из самых распространённых сменных форматов в кафе, магазинах, на складах и производствах. Ниже — готовый календарь на {Y} год при старте цикла с 1 января, а также итоговые цифры по сменам и часам.",
    features: [
      "Цикл 4 дня: 2 рабочих и 2 выходных, поэтому в месяце выходит примерно 15 смен (от 14 до 16 в зависимости от месяца).",
      "Чаще всего работает в паре с 12-часовыми сменами (09:00–21:00) — для круглосуточного формата нужно 4 команды.",
      "Цикл не привязан к началу месяца: если сотрудник начал 30-го числа, график продолжится корректно и в следующем месяце."
    ] },
  { slug: "grafik-3-3", cycle: "3/3", kind: "cycle", work: 3, off: 3, hours: 12,
    name: "График смен 3/3",
    title: "График смен 3/3 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 3/3 на {Y} год: сколько смен в месяце, часов за год. Рассчитайте зарплату и ночные смены в онлайн-калькуляторе.",
    intro: "Трое рабочих дней через трое выходных, как правило с 12-часовыми сменами. Формат распространён на производствах, в охранных структурах и сервисных компаниях.",
    features: [
      "Цикл 6 дней: 3 рабочих и 3 выходных, в месяце выходит в среднем 15 смен.",
      "При 12-часовых сменах годовая выработка — около 2 100–2 200 часов на человека.",
      "Для покрытия 24/7 одной 12-часовой командой нужно 4 сотрудника."
    ] },
  { slug: "grafik-sutki-cherez-troe", cycle: "1/3", kind: "cycle", work: 1, off: 3, hours: 24, is24: true,
    name: "График сутки через трое (1/3)",
    title: "График сутки через трое на {Y} год — календарь и смены",
    desc: "Календарь графика сутки через трое (1/3) на {Y} год: сколько суточных смен и часов. Рассчитайте оплату в онлайн-калькуляторе.",
    intro: "Сутки работы, затем трое суток отдыха. Классика для скорой помощи, охраны, диспетчерских служб и круглосуточных постов.",
    features: [
      "В месяце выходит 7–8 суточных смен — около 180–190 часов.",
      "Переработка сверх нормы компенсируется по ТК РФ (ст. 152) — считайте её в калькуляторе.",
      "Для непрерывного дежурства достаточно 4 человек в команде."
    ] },
  { slug: "grafik-sutki-cherez-sutki", cycle: "1/1", kind: "cycle", work: 1, off: 1, hours: 24, is24: true,
    name: "График сутки через сутки (1/1)",
    title: "График сутки через сутки на {Y} год — календарь и смены",
    desc: "Календарь графика сутки через сутки (1/1) на {Y} год: количество суточных смен и часов. Посчитайте зарплату онлайн.",
    intro: "Сутки работы через сутки отдыха — формат скорой помощи, диспетчеров и охранных предприятий. Требует внимательного контроля переработок.",
    features: [
      "В месяце выходит около 15 суточных смен — это заметно больше нормы, переработки обязательны к компенсации.",
      "Удобно считать в калькуляторе: он сам покажет переработку относительно нормы часов месяца."
    ] },
  { slug: "grafik-sutki-cherez-dvoe", cycle: "1/2", kind: "cycle", work: 1, off: 2, hours: 24, is24: true,
    name: "График сутки через двое (1/2)",
    title: "График сутки через двое на {Y} год — календарь и смены",
    desc: "Календарь графика сутки через двое (1/2) на {Y} год: сколько суточных смен в месяце и часов за год. Онлайн-расчёт оплаты.",
    intro: "Сутки работы, двое отдыха. Встречается в вахтовых графиках и службах с подменой.",
    features: [
      "В месяце выходит 10–11 суточных смен — около 240–260 часов.",
      "Формат обычно применяется вместе с подменным составом на 2–3 человека."
    ] },
  { slug: "grafik-5-2", cycle: "5/2", kind: "cycle", work: 5, off: 2, hours: 8,
    name: "График 5/2 (пятидневка)",
    title: "График смен 5/2 на {Y} год — производственный календарь",
    desc: "Производственный календарь 5/2 на {Y} год: рабочие дни, праздники, часы. Планируйте смены онлайн и выгружайте в Excel.",
    intro: "Классическая пятидневка с выходными в субботу и воскресенье. База для офисов, управляющих компаний и большинства сервисов.",
    features: [
      "Норма часов месяца уже встроена в калькулятор — сразу видно переработку.",
      "Праздничные дни подсвечиваются в календаре и учитываются с коэффициентом ×2."
    ] },
  { slug: "grafik-4-4", cycle: "4/4", kind: "cycle", work: 4, off: 4, hours: 12,
    name: "График смен 4/4",
    title: "График смен 4/4 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 4/4 на {Y} год: смены, часы, ночные. Рассчитайте затраты и зарплату онлайн.",
    intro: "Четыре рабочих дня через четыре выходных — часто с 12-часовыми сменами на производствах и в обслуживающих компаниях.",
    features: [
      "Цикл 8 дней, в месяце выходит в среднем 15 смен по 12 часов.",
      "Годовая выработка — около 2 100 часов на человека."
    ] },
  { slug: "grafik-den-noch-otsypnoy-vyhodnoy", cycle: "dn4", kind: "seq", seq: ["D","N","O","O"], hours: 8,
    name: "График день-ночь-отсыпной-выходной",
    title: "График день-ночь-отсыпной-выходной на {Y} год — календарь",
    desc: "Календарь графика «день-ночь-отсыпной-выходной» на {Y} год: смены, ночные часы, количество смен в месяц. Онлайн-расчёт оплаты.",
    intro: "Цикл из четырёх дней: дневная смена, затем ночная, после неё отсыпной день и выходной. Формат для служб с круглосуточным присутствием — комфортнее, чем чистые ночи подряд.",
    features: [
      "Дневная смена обычно 09:00–21:00, ночная — 21:00–09:00 (настраивается в калькуляторе).",
      "Ночные часы (22:00–06:00) оплачиваются с доплатой — по умолчанию +20% (ст. 154 ТК РФ).",
      "В месяце выходит около 15 смен, из них примерно 7–8 ночных."
    ] },
  { slug: "grafik-2-dnya-2-nochi", cycle: "ddnn2", kind: "seq", seq: ["D","D","N","N","O","O"], hours: 8,
    name: "График 2 дня / 2 ночи / 2 выходных",
    title: "График 2 через 2: день-день-ночь-ночь на {Y} год — календарь",
    desc: "Календарь графика «2 дня, 2 ночи, 2 выходных» на {Y} год: смены, ночные часы, расчёт зарплаты онлайн.",
    intro: "Шестидневный цикл: два дневных, две ночных смены и два выходных. Распространён в ритейле, на складах и в службах доставки.",
    features: [
      "Ночные блоки идут сразу после дневных — сотрудник адаптируется к ночному режиму дважды за цикл.",
      "В месяце выходит около 20 смен (10 дневных и 10 ночных)."
    ] },
  { slug: "grafik-nochnye-2-2", cycle: "nn2", kind: "seq", seq: ["N","N","O","O"], hours: 8,
    name: "График только ночные 2/2",
    title: "График 2/2 только ночные смены на {Y} год — календарь",
    desc: "Календарь ночного графика 2/2 на {Y} год: ночные смены, часы, доплата за ночь. Рассчитайте оплату онлайн.",
    intro: "Только ночные смены по циклу 2 через 2. Так работают некоторые склады, службы поддержки и производства с фиксированным ночным составом.",
    features: [
      "Все смены ночные: почти каждая даёт доплату за часы с 22:00 до 06:00.",
      "В месяце выходит около 15 ночных смен и до 120 ночных часов."
    ] },
  { slug: "grafik-2-2-3", cycle: "2/2/3", kind: "cycle", work: 2, off: 3, hours: 8,
    name: "График смен 2/2/3",
    title: "График смен 2/2/3 на {Y} год — календарь и смены",
    desc: "Календарь графика смен 2/2/3 на {Y} год: смены, часы и расчёт оплаты онлайн. Выгрузка в Excel.",
    intro: "Два рабочих дня, затем три выходных — усечённый вариант 2/2 для команд с нестандартной нагрузкой.",
    features: [
      "В месяце выходит около 12 смен — заметно меньше нормы, удобно как дополнительный график.",
      "Точный цикл (2 рабочих / 3 выходных или иная раскладка) настраивается во вкладке «Своя» калькулятора."
    ] },
  { slug: "grafik-6-1", cycle: "6/1", kind: "cycle", work: 6, off: 1, hours: 8,
    name: "График смен 6/1",
    title: "График смен 6/1 на {Y} год — календарь и смены",
    desc: "Календарь графика смен 6/1 на {Y} год: смены, часы, переработки. Онлайн-расчёт и Excel-выгрузка.",
    intro: "Шесть рабочих дней через один — формат ритейла, общепита и служб с работой всю неделю.",
    features: [
      "В месяце выходит 25–26 смен — переработка относительно нормы почти всегда есть, калькулятор её покажет.",
      "Выходной день лучше фиксировать заранее: в календаре видно, на какие даты он выпадает."
    ] },
  { slug: "grafik-5-5", cycle: "5/5", kind: "cycle", work: 5, off: 5, hours: 12,
    name: "График смен 5/5",
    title: "График смен 5/5 на {Y} год — календарь и смены",
    desc: "Календарь графика смен 5/5 на {Y} год: смены, часы, ночные. Рассчитайте оплату в онлайн-калькуляторе.",
    intro: "Пять рабочих дней через пять выходных — чаще всего вахтовый или двухбригадный формат с 12-часовыми сменами.",
    features: [
      "Цикл 10 дней, в месяце выходит около 15 смен по 12 часов.",
      "Удобен для пар смен: пока одна команда на вахте 5 дней, вторая отдыхает."
    ] },
  { slug: "grafik-4-2", cycle: "4/2", kind: "cycle", work: 4, off: 2, hours: 8,
    name: "График смен 4/2",
    title: "График смен 4/2 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 4/2 на {Y} год: смены, часы, переработки. Рассчитайте зарплату онлайн и выгрузите в Excel.",
    intro: "Четыре рабочих дня через два выходных — непрерывный цикл с плавающими выходными. При 8-часовых сменах выработка близка к норме 40-часовой недели.",
    features: [
      "Формат ещё называют \"четыре через два\". Цикл 6 дней: в месяце выходит в среднем 20 смен по 8 часов.",
      "Выходные смещаются по календарю — планируйте личные дела по таблице ниже.",
      "Переработки относительно нормы считаются калькулятором автоматически."
    ] },
  { slug: "grafik-3-2", cycle: "3/2", kind: "cycle", work: 3, off: 2, hours: 8,
    name: "График смен 3/2",
    title: "График смен 3/2 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 3/2 на {Y} год: сколько смен в месяце, часов за год. Онлайн-расчёт зарплаты и выгрузка в Excel.",
    intro: "Три рабочих дня через два выходных — пятидневный цикл со скользящими выходными. При 8-часовых сменах в месяц выходит около 18 смен и 146 часов.",
    features: [
      "Формат ещё называют \"три через два\". Цикл 5 дней: в месяце выходит в среднем 18 смен по 8 часов.",
      "Часов меньше нормы 40-часовой недели — формат часто используют как гибкий или сокращённый график.",
      "При 12-часовых сменах выработка растёт — переработки считает калькулятор."
    ] },
  { slug: "grafik-12-chasov", kind: "content",
    name: "Смены по 12 часов",
    h1: "График смен по 12 часов: сколько смен в месяц",
    title: "График смен по 12 часов — сколько смен в месяц и переработки",
    desc: "Сколько смен в месяц при 12-часовом графике: таблица по циклам, календарь 2/2, переработки и ночные часы. Расчёт в онлайн-калькуляторе.",
    intro: "Самый частый вариант 12-часового графика — цикл 2/2: 15 смен в месяц и 180 часов. Норма при 40-часовой неделе — примерно 165–175 часов, поэтому 12-часовки почти всегда дают переработку, и её нужно правильно оплачивать.",
    statsHtml: statCard("Смен в месяц (2/2)", 15, "blue") + statCard("Часов в месяц", 180) + statCard("Норма", "165–175") + ctaCard("/calc"),
    content: content12 },
  { slug: "nochnye-smeny", kind: "content",
    name: "Ночные смены",
    h1: "Ночные смены: график и оплата по ТК РФ",
    title: "Ночные смены: график и оплата по ТК РФ — доплата не менее 20%",
    desc: "Ночные смены: часы 22:00–06:00, доплата не менее 20% за каждый ночной час, примеры расчёта зарплаты. Постройте график с ночными в калькуляторе.",
    intro: "Ночной считается смена, в которой больше половины времени приходится на интервал 22:00–06:00. За каждый ночной час работодатель обязан доплачивать — минимум 20% часовой ставки.",
    statsHtml: statCard("Ночные часы", "22–06", "blue") + statCard("Доплата", "от 20%") + statCard("Ночных в смене 20:00–08:00", 8) + ctaCard("/calc"),
    content: contentNochnye },
  { slug: "grafik-na-2027", kind: "content",
    name: "График на 2027 год",
    h1: "График смен на 2027 год: календари всех циклов",
    title: "График смен на 2027 год — календари всех циклов смен",
    desc: "Календари графика смен на 2027 год: 2/2, 3/3, 4/4, сутки через трое и другие циклы. Сколько смен в месяц и за год. Стройте свой график онлайн.",
    intro: "Выберите свой цикл — под ним годовой календарь смен со стартом 1 января 2027 года (это пятница). Своя дата старта задаётся в калькуляторе: он расставит смены на любой период и выгрузит график в Excel.",
    statsHtml: statCard("Циклов в каталоге", 15, "blue") + statCard("Старт календарей", "1 января") + statCard("Выгрузка", "Excel") + ctaCard("/calc?start=2027-01-01"),
    content: contentNa2027 },
];

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a}
a{color:#2563eb;text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:960px;margin:0 auto;padding:0 16px}
header{background:#fff;border-bottom:1px solid #e2e8f0;padding:14px 0}
header .wrap{display:flex;justify-content:space-between;align-items:center}
.logo{display:flex;gap:8px;align-items:center;font-weight:700}
.btn{background:#2563eb;color:#fff!important;padding:9px 16px;border-radius:10px;font-weight:700;font-size:14px}
.btn:hover{background:#1d4ed8;text-decoration:none}
h1{font-size:30px;line-height:1.2;margin:32px 0 12px}
.lead{color:#475569;font-size:17px;line-height:1.6;max-width:720px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin:32px 0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.card .lbl{font-size:11px;color:#64748b;text-transform:uppercase;font-weight:700;letter-spacing:.05em}
.card .val{font-size:34px;font-weight:800;margin-top:6px;color:#1e293b}
.card .val.blue{color:#2563eb}
.card .btn{display:inline-block;margin-top:8px}
h2{font-size:22px;margin:40px 0 12px}
.months{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px;margin:24px 0}
.month{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.month h3{margin:0 0 10px;text-align:center;font-size:15px}
.row{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.dow{text-align:center;font-size:10px;font-weight:700;color:#94a3b8;padding:2px 0}
.cell{aspect-ratio:1;display:flex;align-items:center;justify-content:center;border-radius:6px;font-size:12px;font-weight:500}
.w{background:#3b82f6;color:#fff}
.n{background:#1e293b;color:#fff}
.o{background:#f1f5f9;color:#94a3b8}
.note{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:#475569;margin:10px 0 0}
.dot{display:inline-block;width:10px;height:10px;border-radius:3px;vertical-align:middle;margin-right:5px}
p{line-height:1.65;color:#334155}
ul{line-height:1.7;color:#334155}
.chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:0;list-style:none}
.chips a{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:7px 13px;font-size:14px;color:#475569;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.chips a:hover{color:#2563eb;border-color:#93c5fd;text-decoration:none}
.tbl{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin:16px 0}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:9px 12px;text-align:left;border-top:1px solid #e2e8f0;color:#334155}
th{background:#f1f5f9;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;border-top:none}
h3{margin:24px 0 8px}
footer{padding:32px 0 48px;border-top:1px solid #e2e8f0;margin-top:48px;text-align:center}
`;

// ── Контентные страницы (kind: "content") ──
function statCard(lbl, val, cls) {
  return '<div class="card"><div class="lbl">' + lbl + '</div><div class="val ' + (cls || "") + '">' + val + '</div></div>';
}
function ctaCard(href, label) {
  return '<div class="card"><div class="lbl">Свой график?</div><a class="btn" href="' + href + '">' + (label || "Рассчитать график →") + '</a></div>';
}
function tbl(rows) {
  return '<div class="tbl"><table>' + rows.map(function(r, i) {
    return '<tr>' + r.map(function(c) { return '<' + (i ? "td" : "th") + '>' + c + '</' + (i ? "td" : "th") + '>'; }).join("") + '</tr>';
  }).join("") + '</table></div>';
}
const CONTENT_22 = { kind: "cycle", work: 2, off: 2, hours: 12 };
function content12() {
  return '<h2>Сколько смен в месяц: таблица по циклам</h2>'
    + tbl([
        ["Цикл", "Смен в месяц", "Часов в месяц"],
        ["2/2 (день через 2)", "15", "180"],
        ["3/3", "15", "180"],
        ["4/4", "15", "180"],
        ["5/5", "15", "180"],
        ["Сутки через трое (1/3)", "7–8", "168–192"],
        ["День-ночь-отсыпной-выходной", "15", "180"]
      ])
    + '<h2>Календарь 2/2 на 12-часовых сменах (старт — 1 января)</h2>'
    + '<p>Календарь ниже — для самого популярного варианта: 2/2 со сменами по 12 часов. Циклы 3/3, 4/4 и 5/5 дают тот же ритм — 15 смен в месяц.</p>'
    + '<div class="months">' + MONTHS.map(function(_, m) { return monthHtml(CONTENT_22, m); }).join("") + '</div>'
    + '<div class="note"><span><span class="dot" style="background:#3b82f6"></span>Рабочий день (12 часов)</span><span><span class="dot" style="background:#f1f5f9;border:1px solid #e2e8f0"></span>Выходной</span></div>'
    + '<h2>Переработки при 12-часовом графике</h2>'
    + '<p>180 часов при норме около 170 — это примерно 10–15 сверхурочных часов в месяц. По ТК РФ первые два часа сверхурочной работы оплачиваются не менее чем в полуторном размере, дальнейшие — не менее чем в двойном. Сверхурочные считаются по итогам учётного периода, поэтому в одни месяцы переработки больше, в другие — меньше.</p>'
    + '<ul><li>15 смен × 12 часов = 180 часов в месяц.</li><li>Первые 2 часа переработки — ×1,5, далее — ×2.</li></ul>'
    + '<h2>Ночные часы при 12-часовках</h2>'
    + '<p>Если смена попадает на интервал 22:00–06:00, эти часы оплачиваются с доплатой не менее 20%. В смене с 19:00 до 07:00 это 8 ночных часов — почти половина смены. Подробнее — на странице <a href="/nochnye-smeny/">о ночных сменах</a>.</p>'
    + '<p>Читайте также: <a href="/grafik-2-2/">график смен 2/2</a> и <a href="/blog/skolko-smen-v-mesyace-pri-grafike-2-2">сколько смен при графике 2/2</a>.</p>'
    + '<p>Используйте <a href="/calc">калькулятор графика смен</a>, чтобы расставить 12-часовые смены и получить расчёт нормы, переработок и ночных — с выгрузкой в Excel.</p>';
}
function contentNochnye() {
  return '<h2>Что считается ночной сменой</h2>'
    + '<p>По статье 96 ТК РФ ночное время — это период с 22:00 до 06:00. Смену считают ночной, если больше половины её длительности попадает в этот интервал. Ночная смена сокращается на один час без последующей отработки — если она и так не короче этого часа (сокращение не действует для работников, для которых уже установлена сокращённая продолжительность смены).</p>'
    + '<h2>Сколько ночных часов в вашей смене</h2>'
    + tbl([
        ["Смена", "Ночных часов (22:00–06:00)"],
        ["07:00–19:00 (12 часов, дневная)", "0"],
        ["19:00–07:00 (12 часов)", "8"],
        ["20:00–08:00 (12 часов)", "8"],
        ["15:00–23:00 (8 часов)", "1"],
        ["22:00–06:00 (8 часов, полностью ночная)", "8"],
        ["09:00–21:00 (12 часов)", "0"]
      ])
    + '<h2>Как считается доплата за ночные часы</h2>'
    + '<p>Доплата начисляется за каждый час работы в интервале 22:00–06:00. Минимум — 20% часовой ставки (постановление Правительства РФ № 554), конкретный размер закрепляется в трудовом договоре или локальном акте — многие компании платят 40% и выше.</p>'
    + '<h3>Пример 1: смена 20:00–08:00, ставка 200 ₽/час</h3>'
    + '<p>Всего за смену: 12 часов × 200 ₽ = 2 400 ₽. Ночная часть: 8 часов × 200 ₽ × 20% = 320 ₽ доплаты. Итого за смену — <b>2 720 ₽</b>.</p>'
    + '<h3>Пример 2: только ночные смены 2/2, ставка 200 ₽/час</h3>'
    + '<p>15 смен в месяц, в каждой 8 ночных часов: 15 × 8 × 200 × 20% = <b>4 800 ₽ доплаты в месяц</b> сверх основного заработка.</p>'
    + '<h2>Типовые графики с ночными сменами</h2>'
    + '<ul>'
    + '<li><a href="/grafik-nochnye-2-2/">Только ночные 2 через 2</a> — одна смена через двое суток, все смены ночные.</li>'
    + '<li><a href="/grafik-den-noch-otsypnoy-vyhodnoy/">День-ночь-отсыпной-выходной (ДНОВ)</a> — дневная смена, ночная, отсыпной и выходной.</li>'
    + '<li><a href="/grafik-2-dnya-2-nochi/">2 дня / 2 ночи / 2 выходных</a> — чередование дневных и ночных смен.</li>'
    + '<li><a href="/grafik-12-chasov/">Смены по 12 часов</a> — 15 смен в месяц, ночные часы считаются отдельно.</li>'
    + '</ul>'
    + '<h2>Кого нельзя привлекать к ночным сменам</h2>'
    + '<p>Без согласия к ночной работе не привлекаются беременные женщины и работники младше 18 лет. Работники с инвалидностью, женщины с детьми до трёх лет, одинокие родители детей до пяти лет и некоторые другие категории могут работать ночью только с письменного согласия и при отсутствии медицинских противопоказаний (ст. 96 ТК РФ).</p>'
    + '<h2>Частые вопросы</h2>'
    + '<h3>Сколько часов должна длиться ночная смена?</h3>'
    + '<p>Ночная смена короче дневной на один час — без отработки этого часа. Исключение: если смену не сокращают по договорённости или работнику уже установлена сокращённая продолжительность.</p>'
    + '<h3>Можно ли работать только в ночные смены?</h3>'
    + '<p>Да, если такой режим закреплён в трудовом договоре или графике сменности. Ограничения статьи 96 ТК РФ при этом действуют для всех категорий работников.</p>'
    + '<h3>Как считаются ночные при переработках?</h3>'
    + '<p>Доплата за ночные часы и оплата сверхурочных суммируются: сначала начисляется надбавка за ночь, сверхурочные часы оплачиваются в полуторном (первые два часа) и двойном размере поверх неё.</p>'
    + '<p>Подробные ставки и примеры за текущий год — в статье <a href="/blog/oplata-nochnyh-chasov-v-2026">об оплате ночных часов</a>.</p>'
    + '<p>Используйте <a href="/calc">калькулятор графика смен</a>: он сам посчитает ночные часы в интервале 22:00–06:00 и доплату для любого цикла — с выгрузкой в Excel.</p>';
}
function contentNa2027() {
  const rows = [["Цикл", "Смен в месяц", "Смен за год", "Календарь"]];
  for (const x of PATTERNS) {
    if (x.kind === "content") continue;
    let cnt = 0;
    for (let m = 0; m < 12; m++)
      for (let d = 1; d <= new Date(YEAR, m + 1, 0).getDate(); d++)
        if (shiftType(x, new Date(YEAR, m, d)) !== "O") cnt++;
    rows.push([x.name, String(Math.round(cnt / 12 * 10) / 10).replace(".", ","), String(cnt), '<a href="/' + x.slug + '/">открыть</a>']);
  }
  return '<h2>Сколько смен в ' + YEAR + ' году: таблица по циклам</h2>'
    + tbl(rows)
    + '<p>Число смен — по календарю ' + YEAR + ' года при старте цикла 1 января. Часы зависят от длительности смены: при 12-часовых 15 смен — это 180 часов в месяц.</p>'
    + '<h2>Как построить свой график на год</h2>'
    + '<p>В календарях выше цикл начинается с 1 января — с первого рабочего дня. Если ваша смена стартует в другую дату, постройте график в <a href="/calc?start=' + YEAR + '-01-01">калькуляторе</a>: задайте цикл, дату старта и длительность смены — он расставит смены на весь год, посчитает норму, переработки и ночные, а результат можно скачать в Excel.</p>'
    + '<ul><li>Календарь строится на любую дату старта, а не только на 1 января.</li><li>Для команды до 6 сотрудников можно расставить смены каждому.</li></ul>'
    + '<p>Читайте также: <a href="/blog/kak-sostavit-grafik-smen-na-mesyac">как составить график смен на месяц</a> и <a href="/blog/kakoi-grafik-smen-vybrat">какой график смен выбрать</a>.</p>';
}

function shiftType(p, date) {
  if (p.kind === "content") return "O";
  const start = new Date(YEAR, 0, 1);
  const diff = Math.round((date - start) / 86400000);
  let d;
  if (p.kind === "cycle") {
    d = ((diff % (p.work + p.off)) + (p.work + p.off)) % (p.work + p.off);
    return d < p.work ? "D" : "O";
  }
  d = ((diff % p.seq.length) + p.seq.length) % p.seq.length;
  return p.seq[d];
}

function monthHtml(p, m) {
  const days = new Date(YEAR, m + 1, 0).getDate();
  const startDow = (new Date(YEAR, m, 1).getDay() + 6) % 7;
  let cells = "";
  for (let i = 0; i < startDow; i++) cells += '<div class="cell"></div>';
  for (let d = 1; d <= days; d++) {
    let t = shiftType(p, new Date(YEAR, m, d));
    if (t === "D") t = "w";
    if (t === "N") t = "n";
    if (t === "O") t = "o";
    cells += `<div class="cell ${t}" title="${d} ${MONTHS[m]}">${d}</div>`;
  }
  return `<div class="month"><h3>${MONTHS[m]} ${YEAR}</h3><div class="row">${DOW.map(x => `<div class="dow">${x}</div>`).join("")}</div><div class="row">${cells}</div></div>`;
}

function pageHtml(p) {
  const night = p.seq?.includes("N");
  let shifts = 0, dayShifts = 0, nightShifts = 0, hours = 0;
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= new Date(YEAR, m + 1, 0).getDate(); d++) {
      const t = shiftType(p, new Date(YEAR, m, d));
      if (t === "D") { shifts++; dayShifts++; hours += p.hours; }
      if (t === "N") { shifts++; nightShifts++; hours += p.hours; }
    }
  }
  const perMonth = Math.round(shifts / 12 * 10) / 10;
  const cards = [
    { lbl: "Смен за год", val: shifts, cls: "blue" },
    { lbl: p.is24 ? "Часов (24ч смены)" : `Часов (при ${p.hours}ч)`, val: hours },
    ...(night ? [{ lbl: "Ночных смен", val: nightShifts }] : []),
    { lbl: "В среднем в месяц", val: perMonth }
  ];
  const cta = `<div class="card"><div class="lbl">Свой график?</div><a class="btn" href="/calc?cycle=${p.cycle}&start=${YEAR}-01-01">Рассчитать зарплату →</a></div>`;
  const stats = p.kind === "content" ? p.statsHtml : cards.map(c => `<div class="card"><div class="lbl">${c.lbl}</div><div class="val ${c.cls || ""}">${c.val}</div></div>`).join("") + cta;

  const others = PATTERNS.filter(x => x.slug !== p.slug)
    .map(x => `<a href="/${x.slug}/">${x.name}</a>`).join("\n");

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${p.title.replace(/\{Y\}/g, YEAR)}</title>
<meta name="description" content="${p.desc.replace(/\{Y\}/g, YEAR)}">
<link rel="canonical" href="${DOMAIN}/${p.slug}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${p.title.replace(/\{Y\}/g, YEAR)}">
<meta property="og:description" content="${p.desc.replace(/\{Y\}/g, YEAR)}">
<meta property="og:url" content="${DOMAIN}/${p.slug}/">
<meta property="og:image" content="${DOMAIN}/og-cover.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:site_name" content="Планировщик смен">
<meta property="og:locale" content="ru_RU">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${p.title.replace(/\{Y\}/g, YEAR)}">
<meta name="twitter:description" content="${p.desc.replace(/\{Y\}/g, YEAR)}">
<meta name="twitter:image" content="${DOMAIN}/og-cover.png">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>${CSS}</style>
</head>
<body>
<header><div class="wrap">
  <a href="/" class="logo"><img src="/favicon.svg" alt="Планировщик смен" width="28" height="28"><span>Планировщик смен</span></a>
  <a href="/calc" class="btn">Открыть калькулятор</a>
</div></header>
<main class="wrap">
  <h1>${p.h1 || (p.name + " на " + YEAR + " год: календарь и сколько смен")}</h1>
  <p class="lead">${p.intro.replace(/\{Y\}/g, YEAR)}</p>
  <div class="stats">${stats}</div>
  ${p.content ? p.content() : `<h2>Календарь на ${YEAR} год (старт цикла — 1 января)</h2>
  <div class="months">${MONTHS.map((_, m) => monthHtml(p, m)).join("\n")}</div>
  <div class="note">
    <span><span class="dot" style="background:#3b82f6"></span>Рабочий день${p.is24 ? " (сутки)" : ""}</span>
    ${night ? '<span><span class="dot" style="background:#1e293b"></span>Ночная смена</span>' : ""}
    <span><span class="dot" style="background:#f1f5f9;border:1px solid #e2e8f0"></span>Выходной</span>
  </div>`}
  ${p.features ? `<h2>Особенности графика ${p.name.replace(/^График (смен )?/, '')}</h2>
  <p>Этот формат удобно применять для команд, где требуется предсказуемый ритм работы и равномерное распределение нагрузки. График позволяет планировать выходные заранее и легко просчитывать бюджет на оплату труда. Используйте онлайн-калькулятор, чтобы подстроить параметры под свою команду.</p>
  <ul>${p.features.map(f => `<li>${f.replace(/\{Y\}/g, YEAR)}</li>`).join("")}</ul>
  <p>Читайте также: <a href="/blog/skolko-smen-v-mesyace-pri-grafike-2-2">Сколько смен при графике 2/2</a> и <a href="/blog/kakoi-grafik-smen-vybrat">Какой график смен выбрать</a>.</p>` : ""}
  ${p.cycle ? `<p>Используйте <a href="/calc?cycle=${p.cycle}&start=${YEAR}-01-01">калькулятор графика смен</a>, чтобы рассчитать зарплату, ночные часы и затраты для своей команды — с точной датой старта цикла и выгрузкой в Excel.</p>` : ""}
  <footer>
    <div style="font-size:12px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.08em;margin-bottom:14px">Другие графики смен</div>
    <div class="chips">${others}</div>
  </footer>
</main>
</body>
</html>`;
}

// ── Генерация страниц ──
fs.mkdirSync(OUT, { recursive: true });

const typoDir = path.join(OUT, "grafik-den-noch-otspynoy-vyhodnoy");
if (fs.existsSync(typoDir)) {
  fs.rmSync(typoDir, { recursive: true });
  console.log("Удалена папка с опечаткой: grafik-den-noch-otspynoy-vyhodnoy");
}

for (const p of PATTERNS) {
  const dir = path.join(OUT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), pageHtml(p));
  const kindLabel = p.kind === "content" ? "контент-страница" : (p.is24 ? "сутки" : (p.seq?.includes("N") ? "с ночными" : "дневные"));
  console.log(`OK  /${p.slug}/  (${p.cycle || 'content'}, ${kindLabel})`);
}

// ── Sitemap ──
const urls = [
  { loc: `${DOMAIN}/`, pr: "1.0", freq: "weekly" },
  { loc: `${DOMAIN}/calc`, pr: "0.9", freq: "weekly" },
  ...PATTERNS.map(p => ({ loc: `${DOMAIN}/${p.slug}/`, pr: "0.8", freq: "monthly" })),
  { loc: `${DOMAIN}/blog`, pr: "0.7", freq: "weekly" },
  ...blogPosts.map(b => ({ loc: `${DOMAIN}/blog/${b.slug}`, pr: "0.6", freq: "monthly", lastmod: b.date })),
  { loc: `${DOMAIN}/about`, pr: "0.4", freq: "monthly" },
  { loc: `${DOMAIN}/privacy`, pr: "0.2", freq: "yearly" },
  { loc: `${DOMAIN}/terms`, pr: "0.2", freq: "yearly" },
  { loc: `${DOMAIN}/offer`, pr: "0.2", freq: "yearly" },
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod || LASTMOD}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pr}</priority></url>`).join("\n")}
</urlset>`;
fs.writeFileSync(path.join(OUT, "sitemap.xml"), sitemap);
console.log(`OK  sitemap.xml (${urls.length} URL, lastmod ${LASTMOD})`);
