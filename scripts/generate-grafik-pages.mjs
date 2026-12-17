#!/usr/bin/env node
// Генерирует статичные страницы /grafik-* в frontend/public/ + sitemap.xml
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
import { getNorm, getHolidays } from "../frontend/src/lib/prodCalendar.js";
const OUT = path.join(here, "..", "frontend", "public");
const DOMAIN = "https://shift-planner.ru";
const iso = (d) => d.toISOString().slice(0, 10);
const fmt = (n) => String(n).replace('.', ',');
function plural(n, one, few, many) { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return many; if (n1 > 1 && n1 < 5) return few; if (n1 === 1) return one; return many; }

const STATUTORY_HOLIDAYS = [
  "01-01", "01-02", "01-03", "01-04", "01-05", "01-06", "01-07", "01-08",
  "02-23", "03-08", "05-01", "05-09", "06-12", "11-04"
];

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
const MONTHS_GENITIVE = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const MONTHS_PREPOSITIONAL = ["январе","феврале","марте","апреле","мае","июне","июле","августе","сентябре","октябре","ноябре","декабре"];

const MONTHS_GEN = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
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

// ── События Метрики для кластера норм ──
const TRACKING_JS = `
<script>
(function(){
  function goal(name, params){
    try {
      if (typeof window.ym === "function") window.ym(114078577, "reachGoal", name, params);
    } catch(e) {}
  }
  document.querySelectorAll('a[href^="/calc"]').forEach(function(a){
    a.addEventListener('click', function(){ goal("norm_calc_click", { page: location.pathname }); });
  });
  var hrs = document.getElementById('hrs');
  var mailBtn = document.querySelector('.mailform .btn');
  if (hrs) hrs.addEventListener('input', function(){
    if (hrs.value && !isNaN(parseFloat(hrs.value))) goal("norm_widget_used");
  });
  if (mailBtn) mailBtn.addEventListener('click', function(){ goal("norm_mailform_click"); });
})();
</script>`;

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
    { lbl: "В среднем в месяц", val: fmt(perMonth) }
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
    <div style="margin-top:20px; font-size:12px; color:#94a3b8;">
      <a href="/norma-rabochego-vremeni-${MONTHS_GEN[new Date().getMonth()]}-${YEAR}/" style="color:#2563eb; text-decoration:none;">Норма рабочего времени в этом месяце →</a>
    </div>
  </footer>
</main>
<!-- YM_COUNTER_START_114078577 -->
<script type="text/javascript">
(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();
for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
ym(114078577, "init", {
  clickmap: true,
  trackLinks: true,
  accurateTrackBounce: true,
  webvisor: true,
  ecommerce: "dataLayer"
});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114078577" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /YM_COUNTER_END -->

<!-- UTM_PROPAGATION_START -->
<script>
/* UTM_PROPAGATION: прокидывает utm_campaign=norma* и yclid на все ссылки /calc */
(function(){
  try {
    var u = new URLSearchParams(location.search);
    var isPaid = u.get("utm_medium") === "cpc" || !!u.get("yclid");
    if (!isPaid) return;
    var campaign = u.get("utm_campaign") || "";

    var yclid = u.get("yclid");
    document.querySelectorAll('a[href^="/calc"]').forEach(function(a){
      var l = new URL(a.getAttribute("href"), location.origin);
      l.searchParams.set("utm_campaign", campaign);
      if (yclid) l.searchParams.set("yclid", yclid);
      a.setAttribute("href", l.pathname + l.search);
    });
  } catch(e) {}
})();
</script>
<!-- /UTM_PROPAGATION_END -->
${TRACKING_JS}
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

// ── Генерация страниц НОРМ ──
const NORM_YEARS = [2026, 2027];

for (const year of NORM_YEARS) {
  for (let m = 0; m < 12; m++) {
    const monthName = MONTHS_PREPOSITIONAL[m];
    const monthSlug = MONTHS_GEN[m];
    const norm40 = getNorm(year, m);
    if (norm40 === null) continue;
    const norm36 = getNorm(year, m, 36);
    const norm24 = getNorm(year, m, 24);
    
    // Считаем рабочие дни (без выходных и праздников)
    const off = new Set(getHolidays(year));
    let workDays = 0;
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(m+1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, m, d)).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (off.has(dateStr)) continue;
      workDays++;
    }

    let hasShortMonth = false;
    {
      const off = new Set(getHolidays(year));
      const stdHol = new Set(STATUTORY_HOLIDAYS.map(md => `${year}-${md}`));
      for (let d = 1; d <= daysInMonth; d++) {
        const dow = new Date(Date.UTC(year, m, d)).getUTCDay();
        const nextDayStr = new Date(Date.UTC(year, m, d + 1)).toISOString().slice(0, 10);
        const isShort = stdHol.has(nextDayStr) && dow !== 0 && dow !== 6;
        if (isShort) hasShortMonth = true;
      }
    }

    const normHtml = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Норма рабочего времени в ${monthName} ${year} года: ${fmt(norm40)} часов — сколько рабочих дней</title>
<meta name="description" content="Норма часов в ${monthName} ${year}: ${fmt(norm40)} ч при 40-часовой неделе, ${fmt(norm36)} ч при 36-часовой, ${fmt(norm24)} ч при 24-часовой. Рабочих дней: ${workDays}. Производственный календарь с праздниками и сокращёнными днями.">
<link rel="canonical" href="https://shift-planner.ru/norma-rabochego-vremeni-${monthSlug}-${year}/">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Inter',system-ui,sans-serif; background:#f8fafc; color:#0f172a; line-height:1.55; }
  .wrap { max-width:860px; margin:0 auto; padding:0 16px; }
  header { background:#fff; border-bottom:1px solid #e2e8f0; padding:14px 0; }
  header .wrap { display:flex; justify-content:space-between; align-items:center; }
  .logo { font-weight:700; font-size:17px; }
  .crumbs { font-size:12px; color:#94a3b8; padding:14px 0 0; }
  .crumbs a { color:#94a3b8; text-decoration:none; }
  .crumbs a:hover { color:#2563eb; }
  h1 { font-size:26px; line-height:1.25; margin:8px 0 4px; }
  .lead { color:#475569; font-size:15px; }
  .top-row { display:flex; gap:20px; margin-top:24px; align-items:stretch; flex-wrap:wrap; }
  .info-col { flex:1 1 300px; background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:26px; display:flex; flex-direction:column; justify-content:center; }
  .calendar-col { flex:2 1 400px; background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:24px; }
  .big { font-size:64px; font-weight:700; color:#059669; line-height:1; white-space:nowrap; margin-bottom:16px; }
  .big small { font-size:22px; font-weight:400; color:#059669; }
  .facts { display:flex; flex-direction:column; gap:10px; font-size:15px; margin-bottom:20px; color:#334155; }
  .facts b { color:#0f172a; }
  .cta-btn { display:inline-flex; align-items:center; justify-content:center; background:#2563eb; color:#fff; padding:14px 28px; border-radius:12px; font-weight:700; font-size:16px; text-decoration:none; transition:background .2s; text-align:center; width:100%; }
  .cta-btn:hover { background:#1d4ed8; text-decoration:none; }
  .widget { background:#fff; border:2px solid #059669; border-radius:18px; padding:22px; margin-top:22px; }
  .widget h2 { font-size:19px; margin-bottom:4px; }
  .widget p.sub { font-size:14px; color:#475569; margin-bottom:14px; }
  .row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
  input[type=number] { flex:1; min-width:160px; padding:11px 14px; border:1px solid #cbd5e1; border-radius:12px; font-size:15px; outline:none; }
  input[type=number]:focus { border-color:#059669; }
  .btn { background:#059669; color:#fff; border:0; padding:11px 20px; border-radius:12px; font-weight:700; font-size:15px; cursor:pointer; text-decoration:none; display:inline-block; }
  .verdict { margin-top:12px; padding:12px 16px; border-radius:12px; font-size:15px; font-weight:700; display:none; }
  .over { background:#fef2f2; color:#b91c1c; }
  .under { background:#ecfdf5; color:#047857; }
  .mailform { margin-top:12px; display:none; gap:10px; flex-wrap:wrap; }
  .mailform input { flex:2; min-width:180px; padding:11px 14px; border:1px solid #cbd5e1; border-radius:12px; font-size:15px; outline:none; }
  h2.sec { font-size:21px; margin:34px 0 10px; }
  table { width:100%; border-collapse:collapse; background:#fff; border:1px solid #e2e8f0; border-radius:14px; overflow:hidden; font-size:14px; }
  th { background:#f1f5f9; text-align:left; padding:9px 12px; font-size:12px; text-transform:uppercase; color:#64748b; letter-spacing:.4px; }
  td { padding:8px 12px; border-top:1px solid #f1f5f9; }
  td a { color:#0f172a; text-decoration:none; font-weight:500; display:block; margin:-8px -12px; padding:8px 12px; }
  td a:hover { color:#2563eb; background:#f8fafc; }
  .cur { background:#ecfdf5; font-weight:700; }
  .cur a { color:#065f46; }
  .info { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:20px; margin-top:22px; font-size:14px; color:#334155; }
  .info b.t { display:block; font-size:16px; color:#0f172a; margin-bottom:6px; }
  footer { margin-top:36px; border-top:1px solid #e2e8f0; padding:18px 0 30px; font-size:12px; color:#94a3b8; }
  .calendar { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:16px; margin-top:22px; }
  .cal-row { display:grid; grid-template-columns:repeat(7,1fr); gap:4px; text-align:center; margin-bottom:4px; }
  .cal-dow { font-size:11px; font-weight:700; color:#94a3b8; padding:4px 0; }
  .cal-cell { aspect-ratio:1; display:flex; align-items:center; justify-content:center; border-radius:6px; font-size:13px; font-weight:500; position:relative; border:1px solid transparent; }
  .cal-empty { background:transparent; }
  .cal-weekend { color:#dc2626; background:#fef2f2; }
  .cal-holiday { background: repeating-linear-gradient(45deg, #fee2e2, #fee2e2 4px, #fecaca 4px, #fecaca 8px) !important; color:#991b1b; font-weight:700; border-color:#fca5a5; }
  .cal-short { color:#b45309; font-weight:700; }
  .cal-note { font-size:12px; color:#64748b; margin-top:10px; display:flex; gap:16px; flex-wrap:wrap; }
  .cal-dot { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:4px; vertical-align:middle; }
  .pager { display:flex; justify-content:space-between; margin-top:20px; font-size:14px; }
  .pager a { color:#2563eb; text-decoration:none; }
  .pager a:hover { text-decoration:underline; }
</style>
</head>
<body>
<header><div class="wrap"><a href="/" class="logo">Планировщик смен</a><a href="/calc?month=${year}-${String(m+1).padStart(2, '0')}" style="font-size:13px;color:#0d9488;">Открыть калькулятор</a></div></header>
<div class="wrap">
  <div class="crumbs"><a href="/">Главная</a> → <a href="/norma-rabochego-vremeni/">Норма рабочего времени</a> → <a href="/norma-rabochego-vremeni-${year}/">${year}</a> → ${MONTHS[m]} ${year}</div>
  <h1>Норма рабочего времени в ${monthName} ${year} года</h1>
  <p class="lead">Норма часов в ${monthName} ${year} — <b>${fmt(norm40)} ч</b> при 40-часовой неделе. Рабочих дней: ${workDays}. Ниже — таблица по месяцам и календарь с праздниками.</p>
  
  <div class="top-row">
    <div class="info-col">
      <div class="big">${fmt(norm40)}<small> ч.</small></div>
      <div class="facts">
        <div><b>Рабочих дней:</b> ${workDays}</div>
        <div><b>36-часовая неделя:</b> ${fmt(norm36)} ч.</div>
        <div><b>24-часовая неделя:</b> ${fmt(norm24)} ч.</div>
      </div>
      <a href="/calc?month=${year}-${String(m+1).padStart(2, '0')}" class="cta-btn">Рассчитать свой график →</a>
    </div>
    <div class="calendar-col">
      <div class="cal-row"><div class="cal-dow">Пн</div><div class="cal-dow">Вт</div><div class="cal-dow">Ср</div><div class="cal-dow">Чт</div><div class="cal-dow">Пт</div><div class="cal-dow">Сб</div><div class="cal-dow">Вс</div></div>
      <div class="cal-row">
        ${(() => {
          let startDow = (new Date(year, m, 1).getDay() + 6) % 7;
          let cells = "";
          for (let i = 0; i < startDow; i++) cells += '<div class="cal-cell cal-empty"></div>';
          const daysInMonth = new Date(year, m + 1, 0).getDate();
          const off = new Set(getHolidays(year));
          const stdHol = new Set(STATUTORY_HOLIDAYS.map(md => `${year}-${md}`));
          for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(m+1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dow = new Date(Date.UTC(year, m, d)).getUTCDay();
            const isHoliday = off.has(dateStr);
            const nextDayStr = new Date(Date.UTC(year, m, d + 1)).toISOString().slice(0, 10);
            const isShort = stdHol.has(nextDayStr) && dow !== 0 && dow !== 6;
            let cls = "cal-cell";
            if (dow === 0 || dow === 6) cls += " cal-weekend";
            if (isHoliday) cls += " cal-holiday";
            if (isShort) cls += " cal-short";
            cells += `<div class="${cls}">${d}${isShort ? '*' : ''}</div>`;
          }
          return cells;
        })()}
      </div>
      <div class="cal-note">
        <span><span class="cal-dot" style="background: repeating-linear-gradient(45deg, #fee2e2, #fee2e2 4px, #fecaca 4px, #fecaca 8px);"></span>Праздничный выходной</span>
        <span><span class="cal-dot" style="background:#fef2f2; border:1px solid #fca5a5;"></span>Выходной (сб/вс)</span>
        <span><b>*</b> — сокращённый на 1 час день</span>
      </div>
    </div>
  </div>

  <h2 class="sec">Сколько рабочих дней в ${monthName} ${year}</h2>
  <p>В ${monthName} ${year} — <b>${workDays} ${plural(workDays, 'рабочий день', 'рабочих дня', 'рабочих дней')}</b> и ${daysInMonth - workDays} выходных/праздничных. Праздники и переносы учитываются по производственному календарю ${year} года.</p>

  <h2 class="sec">Норма при 36- и 24-часовой неделе</h2>
  <p>При 36-часовой рабочей неделе норма в ${monthName} ${year} — <b>${fmt(norm36)} ч</b>, при 24-часовой — <b>${fmt(norm24)} ч</b>. В сокращённые предпраздничные дни норма уменьшается на 1 час независимо от длины недели.</p>

  <div class="widget" id="widget">
    <h2>Проверьте свою переработку</h2>
    <p class="sub">Введите отработанные часы — сравним с нормой ${fmt(norm40)} ч.</p>
    <div class="row">
      <input type="number" id="hrs" placeholder="Например, ${fmt(norm40 + 8)}" oninput="calc()">
      <div id="verdict" class="verdict"></div>
    </div>
    <div class="mailform" id="mailform">
      <a href="/calc?month=${year}-${String(m+1).padStart(2, '0')}" class="btn">Составить график без переработок →</a>
    </div>
  </div>
  
  <h2 class="sec">Норма рабочего времени по месяцам ${year}</h2>
  <table id="normTable">
    <tr><th>Месяц</th><th>40 ч/нед</th><th>36 ч/нед</th><th>24 ч/нед</th></tr>
    ${MONTHS.map((mn, i) => {
      const n40 = getNorm(year, i);
      if (n40 === null) return '';
      const n36 = getNorm(year, i, 36);
      const n24 = getNorm(year, i, 24);
      return `<tr data-month="${i + 1}"><td><a href="/norma-rabochego-vremeni-${MONTHS_GEN[i]}-${year}/">${mn}</a></td><td>${fmt(n40)}</td><td>${fmt(n36)}</td><td>${fmt(n24)}</td></tr>`;
    }).join('')}
  </table>

  <div class="pager">
    ${m > 0 
      ? `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[m-1]}-${year}/">← Норма в ${MONTHS_PREPOSITIONAL[m-1]} ${year}</a>`
      : `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[11]}-${year-1}/">← Норма в декабре ${year-1}</a>`}
    ${m < 11 
      ? `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[m+1]}-${year}/">Норма в ${MONTHS_PREPOSITIONAL[m+1]} ${year} →</a>`
      : `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[0]}-${year+1}/">Норма в январе ${year+1} →</a>`}
  </div>

  <div class="info"><span class="t">Как считается норма</span>
    Норма исчисляется по расчётному графику пятидневной недели (приказ Минздравсоцразвития № 588н). Накануне нерабочих праздничных дней рабочий день сокращается на час (ст. 95 ТК РФ).</div>
  <div class="info"><span class="t">Для сменных графиков</span>
    Норма не делится на смены. Сравнивайте фактические часы с месячной нормой за учётный период (ст. 104 ТК РФ). <a href="/calc?month=${year}-${String(m+1).padStart(2, '0')}" style="color:#0d9488; font-weight:bold;">Калькулятор</a> сам посчитает переработку.</div>
  <footer>Источник: производственный календарь на ${year} год.</footer>
</div>
<script>
  function calc(){
    const v = parseFloat(document.getElementById('hrs').value);
    const vEl = document.getElementById('verdict');
    const mEl = document.getElementById('mailform');
    if (isNaN(v)) { vEl.style.display='none'; mEl.style.display='none'; return; }
    const d = Math.round((v - ${norm40})*10)/10;
    vEl.style.display='block';
    mEl.style.display='flex';
    if (d > 0) { vEl.className='verdict over'; vEl.textContent='Переработка +' + String(d).replace('.', ',') + ' ч.'; }
    else { vEl.className='verdict under'; vEl.textContent='До нормы осталось ' + String(Math.abs(d)).replace('.', ',') + ' ч.'; }
  }
  
  (function() {
    const now = new Date();
    if (now.getFullYear() === ${year}) {
      const curMonth = now.getMonth() + 1;
      const row = document.querySelector('tr[data-month="' + curMonth + '"]');
      if (row) row.classList.add("cur");
    }
  })();
</script>
<!-- YM_COUNTER_START_114078577 -->
<script type="text/javascript">
(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();
for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
ym(114078577, "init", {
  clickmap: true,
  trackLinks: true,
  accurateTrackBounce: true,
  webvisor: true,
  ecommerce: "dataLayer"
});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114078577" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /YM_COUNTER_END -->

<!-- UTM_PROPAGATION_START -->
<script>
/* UTM_PROPAGATION: прокидывает utm_campaign=norma* и yclid на все ссылки /calc */
(function(){
  try {
    var u = new URLSearchParams(location.search);
    var isPaid = u.get("utm_medium") === "cpc" || !!u.get("yclid");
    if (!isPaid) return;
    var campaign = u.get("utm_campaign") || "";

    var yclid = u.get("yclid");
    document.querySelectorAll('a[href^="/calc"]').forEach(function(a){
      var l = new URL(a.getAttribute("href"), location.origin);
      l.searchParams.set("utm_campaign", campaign);
      if (yclid) l.searchParams.set("yclid", yclid);
      a.setAttribute("href", l.pathname + l.search);
    });
  } catch(e) {}
})();
</script>
<!-- /UTM_PROPAGATION_END -->
${TRACKING_JS}
</body>
</html>`;
    const dir = path.join(OUT, `norma-rabochego-vremeni-${monthSlug}-${year}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), normHtml);
    console.log(`OK  /norma-rabochego-vremeni-${monthSlug}-${year}/`);
  }
}


// ── Генерация хаба и годовых страниц ──


function getYearStats(year) {
  let totalNorm = 0;
  let totalNorm36 = 0;
  let totalNorm24 = 0;
  let totalWorkDays = 0;
  let shortDaysList = [];
  for (let m = 0; m < 12; m++) {
    const n = getNorm(year, m);
    if (n === null) return null;
    totalNorm += n;
    totalNorm36 += getNorm(year, m, 36);
    totalNorm24 += getNorm(year, m, 24);
    const off = new Set(getHolidays(year));
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(m+1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, m, d)).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (off.has(dateStr)) continue;
      totalWorkDays++;
    }
  }
  const statutory = new Set(STATUTORY_HOLIDAYS.map(md => `${year}-${md}`));
  const off = new Set(getHolidays(year));
  for (const h of statutory) {
    let cur = new Date(h + "T00:00:00Z");
    cur.setUTCDate(cur.getUTCDate() - 1);
    while (cur.getUTCDay() === 0 || cur.getUTCDay() === 6) {
      cur.setUTCDate(cur.getUTCDate() - 1);
    }
    const s = iso(cur);
    if (off.has(s) || statutory.has(s)) continue;
    if (cur.getUTCFullYear() === year) {
      shortDaysList.push(`${cur.getUTCDate()} ${MONTHS_GENITIVE[cur.getUTCMonth()]}`);
    }
  }
  const totalShortDays = shortDaysList.length;
  return { totalNorm: Math.round(totalNorm * 10) / 10, totalNorm36: Math.round(totalNorm36 * 10) / 10, totalNorm24: Math.round(totalNorm24 * 10) / 10, totalWorkDays, totalShortDays, shortDaysList };
}

const YEAR_STATS_2026 = getYearStats(2026);
const YEAR_STATS_2027 = getYearStats(2027);

const hubHtml = `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Норма рабочего времени (часов) — 2026 и 2027, при 40, 36 и 24-часовой неделе</title>
  <meta name="description" content="Норма часов в 2026 и 2027 году: сколько часов в неделю, месяц и год при 40-, 36- и 24-часовой рабочей неделе. Таблица по месяцам, производственный календарь, сокращённые дни.">
  <link rel="canonical" href="https://shift-planner.ru/norma-rabochego-vremeni/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Норма рабочего времени: сколько часов в неделю, месяц и год">
  <meta property="og:description" content="Таблицы нормы часов на 2026 и 2027 год при 40-, 36- и 24-часовой неделе. Ссылки на каждый месяц.">
  <meta property="og:url" content="https://shift-planner.ru/norma-rabochego-vremeni/">
  <meta property="og:image" content="https://shift-planner.ru/og-cover.png">
  <meta property="og:site_name" content="Планировщик смен">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>
    :root { --green:#16a34a; --green-d:#15803d; --blue:#2563eb; --bg:#f8fafc; --card:#fff; --border:#e5e7eb; --text:#0f172a; --muted:#64748b; }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:'Inter',system-ui,sans-serif; color:var(--text); background:var(--bg); line-height:1.6; }
    .wrap { max-width:1080px; margin:0 auto; padding:0 20px; }
    a { color:var(--blue); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .crumbs { font-size:13px; color:var(--muted); padding:14px 0; }
    .crumbs a { color:var(--muted); }
    h1 { font-size:32px; line-height:1.25; margin:8px 0 12px; }
    .lead { font-size:17px; color:var(--muted); max-width:720px; }
    .lead b { color:var(--text); }
    .cards3 { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin:28px 0; }
    .stat { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:24px; }
    .stat .num { font-size:40px; font-weight:800; color:var(--green); line-height:1.1; }
    .stat .lbl { font-size:14px; color:var(--muted); margin-top:6px; }
    section { margin:40px 0; }
    h2 { font-size:24px; margin-bottom:14px; }
    h3 { font-size:18px; margin:20px 0 8px; }
    table { width:100%; border-collapse:collapse; background:var(--card); border-radius:12px; overflow:hidden; font-size:15px; }
    th, td { padding:12px 16px; border-bottom:1px solid var(--border); text-align:left; }
    thead th { background:#f1f5f9; font-size:12px; text-transform:uppercase; letter-spacing:.4px; color:var(--muted); }
    tr:last-child td { border-bottom:none; }
    td.num { text-align:right; font-variant-numeric:tabular-nums; }
    .years { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
    .year-card { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:24px; }
    .year-card .num { font-size:34px; font-weight:800; color:var(--green); }
    .year-card .go { margin-top:12px; }
    .btn { display:inline-block; background:var(--blue); color:#fff; font-weight:600; padding:14px 28px; border-radius:12px; }
    .btn:hover { background:#1d4ed8; text-decoration:none; }
    .btn.green { background:var(--green); }
    .btn.green:hover { background:var(--green-d); }
    .months { display:grid; grid-template-columns:repeat(6,1fr); gap:10px; }
    .months a { display:block; background:var(--card); border:1px solid var(--border); border-radius:10px; padding:10px 8px; text-align:center; font-size:14px; color:var(--text); }
    .months a:hover { border-color:var(--green); text-decoration:none; }
    .months .yr { font-size:12px; color:var(--muted); }
    .info { background:var(--card); border:1px solid var(--border); border-radius:16px; padding:24px; }
    .info p { margin:10px 0; }
    .faq details { background:var(--card); border:1px solid var(--border); border-radius:12px; margin-bottom:10px; padding:14px 18px; }
    .faq summary { font-weight:600; cursor:pointer; }
    .faq details p { margin-top:10px; color:#334155; }
    .cta-box { border:2px solid var(--green); border-radius:16px; padding:24px; background:var(--card); }
    footer { margin-top:48px; padding:24px 0; color:var(--muted); font-size:14px; border-top:1px solid var(--border); }
    @media (max-width:720px) {
      .cards3 { grid-template-columns:1fr; }
      .years { grid-template-columns:1fr; }
      .months { grid-template-columns:repeat(3,1fr); }
      h1 { font-size:24px; }
    }
  </style>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Какая норма часов в месяц при 40-часовой неделе?",
        "acceptedAnswer": { "@type": "Answer", "text": "Норма считается по производственному календарю: 8 часов × число рабочих дней, минус 1 час в каждом сокращённом предпраздничном дне. В разные месяцы выходит от 120 (январь 2027) до 184 (июль 2026) часов." }
      },
      {
        "@type": "Question",
        "name": "Сколько часов в год при 40-часовой неделе?",
        "acceptedAnswer": { "@type": "Answer", "text": "В 2026 году — ${fmt(YEAR_STATS_2026.totalNorm)} часов при ${YEAR_STATS_2026.totalWorkDays} рабочих днях, в 2027 году — ${fmt(YEAR_STATS_2027.totalNorm)} часов при ${YEAR_STATS_2027.totalWorkDays} рабочих днях. Совпадение цифр не ошибка: количество рабочих дней в обоих годах одинаковое." }
      },
      {
        "@type": "Question",
        "name": "Норма при 36-часовой и 24-часовой неделе",
        "acceptedAnswer": { "@type": "Answer", "text": "При 36-часовой неделе норма дня — 7,2 часа, при 24-часовой — 4,8 часа. Годовые нормы: ${fmt(YEAR_STATS_2026.totalNorm36)} и ${fmt(YEAR_STATS_2026.totalNorm24)} часа. Сокращённые предпраздничные дни уменьшают норму на 1 час независимо от продолжительности недели." }
      },
      {
        "@type": "Question",
        "name": "Какая норма при графике 2/2?",
        "acceptedAnswer": { "@type": "Answer", "text": "Норма календаря применяется к сменным графикам так же, как и к пятидневке: всё, что выработано сверх неё, — переработка. При графике 2/2 и 12-часовых сменах выходит около 180 часов (обычно выше нормы), а при 8-часовых — около 120 часов (ниже нормы). Сверить свой график можно в калькуляторе." }
      }
    ]
  }
  </script>
</head>
<body>
<div class="wrap">
  <nav class="crumbs"><a href="/">Главная</a> → Норма рабочего времени</nav>
  <h1>Норма рабочего времени: сколько часов в неделю, месяц и год</h1>
  <p class="lead">Норма часов при 40-часовой рабочей неделе — <b>40 часов в неделю и 8 часов в день</b>. За 2026 год — <b>1970 часов</b>, за 2027 год — <b>1970 часов</b>. Ниже — точные таблицы по месяцам с учётом праздников и сокращённых дней.</p>
  <div class="cards3">
    <div class="stat"><div class="num">40 ч</div><div class="lbl">стандарт по ТК РФ (ст. 91)</div></div>
    <div class="stat"><div class="num">176 ч</div><div class="lbl">в декабре 2026 года</div></div>
    <div class="stat"><div class="num">1970 ч</div><div class="lbl">за 2026 год при 40-часовой неделе</div></div>
  </div>
  <div class="cta-box" style="margin:28px 0;">
    <b>Сверьте свою выработку с нормой.</b> Введите свой график — калькулятор покажет часы, переработки и ночные доплаты.
    <p style="margin-top:12px;"><a class="btn" href="/calc">Рассчитать свой график →</a></p>
  </div>
  <section>
    <h2>Норма часов при 40, 36 и 24-часовой неделе</h2>
    <table>
      <thead><tr><th>Период</th><th class="num">40 ч/нед</th><th class="num">36 ч/нед</th><th class="num">24 ч/нед</th></tr></thead>
      <tbody>
        <tr><td>В день</td><td class="num">8 ч</td><td class="num">7,2 ч</td><td class="num">4,8 ч</td></tr>
        <tr><td>В неделю</td><td class="num">40 ч</td><td class="num">36 ч</td><td class="num">24 ч</td></tr>
        <tr><td>В месяц (среднее)</td><td class="num">≈164,2 ч</td><td class="num">≈147,7 ч</td><td class="num">≈98,3 ч</td></tr>
              <tr><td>В год 2026</td><td class="num">${fmt(YEAR_STATS_2026.totalNorm)} ч</td><td class="num">${fmt(YEAR_STATS_2026.totalNorm36)} ч</td><td class="num">${fmt(YEAR_STATS_2026.totalNorm24)} ч</td></tr>
      <tr><td>В год 2027</td><td class="num">${fmt(YEAR_STATS_2027.totalNorm)} ч</td><td class="num">${fmt(YEAR_STATS_2027.totalNorm36)} ч</td><td class="num">${fmt(YEAR_STATS_2027.totalNorm24)} ч</td></tr>
      </tbody>
    </table>
    <p style="color:var(--muted); font-size:14px; margin-top:8px;">Среднее в месяц = годовая норма ÷ 12. Точная норма каждого месяца зависит от числа рабочих дней и сокращённых дней — смотрите таблицу ниже.</p>
  </section>
  <section>
    <h2>Норма рабочего времени по месяцам</h2>
    <div class="months">
      ${MONTHS.map((mn, i) => `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[i]}-2026/">${mn} <span class="yr">2026 · ${getNorm(2026, i)} ч</span></a>`).join("")}
      ${MONTHS.map((mn, i) => `<a href="/norma-rabochego-vremeni-${MONTHS_GEN[i]}-2027/">${mn} <span class="yr">2027 · ${getNorm(2027, i)} ч</span></a>`).join("")}
    </div>
  </section>
  <section>
    <h2>Норма по годам</h2>
    <div class="years">
      <div class="year-card">
        <div class="num">2026</div>
        <p>${YEAR_STATS_2026.totalWorkDays} рабочих дней, ${YEAR_STATS_2026.totalShortDays} сокращённых.<br>Норма: <b>${fmt(YEAR_STATS_2026.totalNorm)} часов</b> при 40-часовой неделе.</p>
        <div class="go"><a href="/norma-rabochego-vremeni-2026/">Норма часов на 2026 год →</a></div>
      </div>
      <div class="year-card">
        <div class="num">2027</div>
        <p>${YEAR_STATS_2027.totalWorkDays} рабочих дней, ${YEAR_STATS_2027.totalShortDays} сокращённых.<br>Норма: <b>${fmt(YEAR_STATS_2027.totalNorm)} часов</b> при 40-часовой неделе.</p>
        <div class="go"><a href="/norma-rabochego-vremeni-2027/">Норма часов на 2027 год →</a></div>
      </div>
    </div>
  </section>
  <section class="info">
    <h2>Как считается норма рабочего времени</h2>
    <p>Норма исчисляется по графику пятидневной рабочей недели: продолжительность недели делится на 5 — это норма дня. Из неё исключаются выходные (суббота, воскресенье) и праздничные дни по ст. 112 ТК РФ, а рабочие дни, непосредственно предшествующие празднику, сокращаются на 1 час (ст. 95 ТК РФ).</p>
    <p>Порядок расчёта норм установлен приказом Минздравсоцразвития России от 13.08.2009 № 588н. Перенос выходных, совпадающих с праздниками, утверждается ежегодным постановлением Правительства.</p>
    <p>При 36-часовой неделе норма дня — 7,2 часа, при 24-часовой — 4,8 часа. Сокращённый день уменьшает норму на 1 час независимо от длины недели.</p>
  </section>
  <section class="info">
    <h2>Норма при сменных графиках</h2>
    <p>Если вы работаете по сменному графику, ваша фактическая выработка сравнивается с нормой производственного календаря — разница сверх нормы — это переработка, которая оплачивается в повышенном размере (ст. 152 ТК РФ).</p>
    <ul>
      <li><a href="/grafik-2-2/">График 2/2</a> — при 12-часовых сменах ~180 ч (выше нормы), при 8-часовых — ~120 ч (ниже нормы);</li>
      <li><a href="/grafik-sutki-cherez-troe/">Сутки через трое</a> — как считается норма при смене 24 часа;</li>
      <li><a href="/grafik-5-2/">График 5/2</a> — стандартная пятидневка и её норма.</li>
    </ul>
  </section>
  <section class="faq">
    <h2>Частые вопросы</h2>
    <details><summary>Какая норма часов в месяц при 40-часовой неделе?</summary>
      <p>Норма считается по производственному календарю: 8 часов × число рабочих дней, минус 1 час в каждом сокращённом предпраздничном дне. В разные месяцы выходит от 120 (январь 2027) до 184 (июль 2026) часов.</p></details>
    <details><summary>Сколько часов в год при 40-часовой неделе?</summary>
      <p>В 2026 году — ${fmt(YEAR_STATS_2026.totalNorm)} часов при ${YEAR_STATS_2026.totalWorkDays} рабочих днях, в 2027 году — ${fmt(YEAR_STATS_2027.totalNorm)} часов при ${YEAR_STATS_2027.totalWorkDays} рабочих днях. Совпадение цифр не ошибка: количество рабочих дней в обоих годах одинаковое.</p></details>
    <details><summary>Норма при 36-часовой и 24-часовой неделе</summary>
      <p>7,2 и 4,8 часа в день соответственно. Годовые нормы — ${fmt(YEAR_STATS_2026.totalNorm36)} и ${fmt(YEAR_STATS_2026.totalNorm24)} часа. Сокращённые предпраздничные дни уменьшают норму на 1 час независимо от продолжительности недели.</p></details>
    <details><summary>Какая норма при графике 2/2?</summary>
      <p>Норма календаря применяется к вам так же, как и к пятидневке: всё, что выработано сверх неё, — переработка. При графике 2/2 и 12-часовых сменах выходит около 180 часов (обычно выше нормы), а при 8-часовых — около 120 часов (ниже нормы). Сверить свой график можно в <a href="/calc">калькуляторе</a>.</p></details>
  </section>
  <section class="cta-box">
    <b>Проверьте переработки за свой график.</b>
    <p style="margin-top:10px;"><a class="btn green" href="/calc">Составить график без переработок →</a></p>
  </section>
  <footer>© Shift-Planner — сервис планирования сменных графиков. Норма рабочего времени рассчитана по производственному календарю с учётом постановлений Правительства о переносе выходных.</footer>
</div>
<!-- YM_COUNTER_START_114078577 -->
<script type="text/javascript">
(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();
for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
ym(114078577, "init", {
  clickmap: true,
  trackLinks: true,
  accurateTrackBounce: true,
  webvisor: true,
  ecommerce: "dataLayer"
});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114078577" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /YM_COUNTER_END -->

<!-- UTM_PROPAGATION_START -->
<script>
/* UTM_PROPAGATION: прокидывает utm_campaign=norma* и yclid на все ссылки /calc */
(function(){
  try {
    var u = new URLSearchParams(location.search);
    var isPaid = u.get("utm_medium") === "cpc" || !!u.get("yclid");
    if (!isPaid) return;
    var campaign = u.get("utm_campaign") || "";

    var yclid = u.get("yclid");
    document.querySelectorAll('a[href^="/calc"]').forEach(function(a){
      var l = new URL(a.getAttribute("href"), location.origin);
      l.searchParams.set("utm_campaign", campaign);
      if (yclid) l.searchParams.set("yclid", yclid);
      a.setAttribute("href", l.pathname + l.search);
    });
  } catch(e) {}
})();
</script>
<!-- /UTM_PROPAGATION_END -->
${TRACKING_JS}
</body>
</html>`;

fs.mkdirSync(path.join(OUT, "norma-rabochego-vremeni"), { recursive: true });
fs.writeFileSync(path.join(OUT, "norma-rabochego-vremeni", "index.html"), hubHtml);
console.log("OK  /norma-rabochego-vremeni/");

for (const year of [2026, 2027]) {
  const stats = year === 2026 ? YEAR_STATS_2026 : YEAR_STATS_2027;
  if (!stats) continue;
  
  const yearHtml = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Норма рабочего времени в ${year} году: ${stats.totalNorm} часов — таблица по месяцам</title>
<meta name="description" content="Норма часов в ${year} году: ${stats.totalNorm} ч при 40-часовой неделе, ${stats.totalWorkDays} рабочих дней. Таблица по месяцам с праздниками и сокращёнными днями.">
<link rel="canonical" href="https://shift-planner.ru/norma-rabochego-vremeni-${year}/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Норма рабочего времени в ${year} году: ${stats.totalNorm} часов — таблица по месяцам">
  <meta property="og:description" content="Норма часов в ${year} году: ${stats.totalNorm} ч при 40-часовой неделе, ${stats.totalWorkDays} рабочих дней. Таблица по месяцам с праздниками и сокращёнными днями.">
  <meta property="og:url" content="https://shift-planner.ru/norma-rabochego-vremeni-${year}/">
  <meta property="og:image" content="https://shift-planner.ru/og-cover.png">
  <meta property="og:site_name" content="Планировщик смен">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Inter',system-ui,sans-serif; background:#f8fafc; color:#0f172a; line-height:1.55; }
  .wrap { max-width:860px; margin:0 auto; padding:0 16px; }
  header { background:#fff; border-bottom:1px solid #e2e8f0; padding:14px 0; }
  header .wrap { display:flex; justify-content:space-between; align-items:center; }
  .logo { font-weight:700; font-size:17px; }
  .crumbs { font-size:12px; color:#94a3b8; padding:14px 0 0; }
  .crumbs a { color:#94a3b8; text-decoration:none; }
  .crumbs a:hover { color:#2563eb; }
  h1 { font-size:26px; line-height:1.25; margin:8px 0 4px; }
  .lead { color:#475569; font-size:15px; }
  h2.sec { font-size:21px; margin:34px 0 10px; }
  table { width:100%; border-collapse:collapse; background:#fff; border:1px solid #e2e8f0; border-radius:14px; overflow:hidden; font-size:14px; }
  th { background:#f1f5f9; text-align:left; padding:9px 12px; font-size:12px; text-transform:uppercase; color:#64748b; letter-spacing:.4px; }
  td { padding:8px 12px; border-top:1px solid #f1f5f9; }
  td a { color:#0f172a; text-decoration:none; font-weight:500; display:block; margin:-8px -12px; padding:8px 12px; }
  td a:hover { color:#2563eb; background:#f8fafc; }
  .info { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:20px; margin-top:22px; font-size:14px; color:#334155; }
  .info b.t { display:block; font-size:16px; color:#0f172a; margin-bottom:6px; }
  footer { margin-top:36px; border-top:1px solid #e2e8f0; padding:18px 0 30px; font-size:12px; color:#94a3b8; }
</style>
</head>
<body>
<header><div class="wrap"><a href="/" class="logo">Планировщик смен</a><a href="/calc" style="font-size:13px;color:#0d9488;">Открыть калькулятор</a></div></header>
<div class="wrap">
  <div class="crumbs"><a href="/">Главная</a> → <a href="/norma-rabochego-vremeni/">Норма рабочего времени</a> → ${year}</div>
  <h1>Норма рабочего времени в ${year} году</h1>
  <p class="lead">Норма часов в ${year} году — <b>${stats.totalNorm} часов</b> при 40-часовой неделе. Рабочих дней: ${stats.totalWorkDays}, сокращённых: ${stats.totalShortDays}. Ниже — таблица по месяцам.</p>
  
  <h2 class="sec">Норма по месяцам ${year} года</h2>
  <table>
    <tr><th>Месяц</th><th>40 ч/нед</th><th>36 ч/нед</th><th>24 ч/нед</th></tr>
    ${MONTHS.map((mn, i) => {
      const n40 = getNorm(year, i);
      if (n40 === null) return '';
      const n36 = getNorm(year, i, 36);
      const n24 = getNorm(year, i, 24);
      return `<tr><td><a href="/norma-rabochego-vremeni-${MONTHS_GEN[i]}-${year}/">${mn}</a></td><td>${fmt(n40)}</td><td>${fmt(n36)}</td><td>${fmt(n24)}</td></tr>`;
    }).join('')}
    <tr style="font-weight:700; background:#f1f5f9;">
      <td>Итого за ${year} год</td>
      <td>${stats.totalNorm}</td>
      <td>${String(stats.totalNorm36).replace('.', ',')}</td>
      <td>${String(stats.totalNorm24).replace('.', ',')}</td>
    </tr>
  </table>
  
  <p style="margin-top:20px; font-size:15px; color:#334155;"><b>Сокращённые дни:</b> ${stats.shortDaysList.join(', ')}.</p>
  <p style="margin-top:10px; font-size:15px;"><a href="/norma-rabochego-vremeni-${year === 2026 ? 2027 : 2026}/" style="color:#2563eb; font-weight:600;">Смотрите также: норма рабочего времени на ${year === 2026 ? 2027 : 2026} год →</a></p>

  <div class="cta-box" style="margin:28px 0; border:2px solid #16a34a; border-radius:16px; padding:24px; background:#fff;">
    <b>Сверьте свой график с нормой ${year} года.</b> Введите свой график — калькулятор покажет часы, переработки и ночные доплаты.
    <p style="margin-top:12px;"><a class="btn green" href="/calc" style="display:inline-block; background:#16a34a; color:#fff; font-weight:600; padding:14px 28px; border-radius:12px; text-decoration:none;">Рассчитать свой график →</a></p>
  </div>
  
  <div class="info"><span class="t">Как считается норма</span>
    Норма исчисляется по расчётному графику пятидневной недели (приказ Минздравсоцразвития № 588н). Накануне нерабочих праздничных дней рабочий день сокращается на час (ст. 95 ТК РФ).</div>
  <div class="info"><span class="t">Для сменных графиков</span>
    Норма не делится на смены. Сравнивайте фактические часы с месячной нормой за учётный период (ст. 104 ТК РФ). <a href="/calc">Калькулятор</a> сам посчитает переработку.</div>
  <footer>Источник: производственный календарь на ${year} год.</footer>
</div>
<!-- YM_COUNTER_START_114078577 -->
<script type="text/javascript">
(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();
for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
ym(114078577, "init", {
  clickmap: true,
  trackLinks: true,
  accurateTrackBounce: true,
  webvisor: true,
  ecommerce: "dataLayer"
});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/114078577" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /YM_COUNTER_END -->

<!-- UTM_PROPAGATION_START -->
<script>
/* UTM_PROPAGATION: прокидывает utm_campaign=norma* и yclid на все ссылки /calc */
(function(){
  try {
    var u = new URLSearchParams(location.search);
    var isPaid = u.get("utm_medium") === "cpc" || !!u.get("yclid");
    if (!isPaid) return;
    var campaign = u.get("utm_campaign") || "";

    var yclid = u.get("yclid");
    document.querySelectorAll('a[href^="/calc"]').forEach(function(a){
      var l = new URL(a.getAttribute("href"), location.origin);
      l.searchParams.set("utm_campaign", campaign);
      if (yclid) l.searchParams.set("yclid", yclid);
      a.setAttribute("href", l.pathname + l.search);
    });
  } catch(e) {}
})();
</script>
<!-- /UTM_PROPAGATION_END -->
${TRACKING_JS}
</body>
</html>`;
  fs.mkdirSync(path.join(OUT, `norma-rabochego-vremeni-${year}`), { recursive: true });
  fs.writeFileSync(path.join(OUT, `norma-rabochego-vremeni-${year}`, "index.html"), yearHtml);
  console.log(`OK  /norma-rabochego-vremeni-${year}/`);
}

// ── Sitemap ──
const urls = [
  { loc: `${DOMAIN}/norma-rabochego-vremeni/`, pr: "0.9", freq: "monthly" },
  { loc: `${DOMAIN}/norma-rabochego-vremeni-2026/`, pr: "0.8", freq: "yearly" },
  { loc: `${DOMAIN}/norma-rabochego-vremeni-2027/`, pr: "0.8", freq: "yearly" },
  { loc: `${DOMAIN}/`, pr: "1.0", freq: "weekly" },
  { loc: `${DOMAIN}/calc`, pr: "0.9", freq: "weekly" },
  ...PATTERNS.map(p => ({ loc: `${DOMAIN}/${p.slug}/`, pr: "0.8", freq: "monthly" })),
  ...NORM_YEARS.flatMap(y => MONTHS_GEN.map((mSlug, mIdx) => {
    const n = getNorm(y, mIdx);
    if (n === null) return null;
    return { loc: `${DOMAIN}/norma-rabochego-vremeni-${mSlug}-${y}/`, pr: "0.7", freq: "yearly" };
  }).filter(Boolean)),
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
