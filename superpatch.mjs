// superpatch.mjs — генератор grafik-страниц: +4/2, +3/2, +контентные страницы
// (12-часовки, ночные смены, хаб «на год») + стили таблиц
// Запуск из корня проекта: node superpatch.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const selfPath = fileURLToPath(import.meta.url);
const SKIP = /node_modules|\.git|dist|build|coverage|\.next|\.vite|public|pgdata|asset/;

function findFiles(dir, testFn, acc = [], depth = 0) {
  if (depth > 8) return acc;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (SKIP.test(full)) continue;
    if (entry.isDirectory()) findFiles(full, testFn, acc, depth + 1);
    else if (/\.(tsx?|mjs|jsx?)$/.test(entry.name) && full !== selfPath) {
      let content = '';
      try { content = fs.readFileSync(full, 'utf8'); } catch { continue; }
      if (testFn(content)) acc.push(full);
    }
  }
  return acc;
}

function rep(src, name, marker, old, repl) {
  if (src.includes(marker)) { console.log('ℹ️ ' + name + ' — уже применено, пропускаем'); return { ok: true, text: src }; }
  const n = src.split(old).length - 1;
  if (n === 1) { console.log('✅ ' + name); return { ok: true, text: src.replace(old, () => repl) }; }
  console.warn('⚠️ ' + name + ' — фрагмент не найден или неуникален (' + n + '), проверьте вручную');
  return { ok: false, text: src };
}

// ═══════════════ Поиск генератора ═══════════════
// kind: "seq" есть только в генераторе страниц — патч сам его не содержит
const genFiles = findFiles(here, c => c.includes('kind: "seq"') && c.includes('const YEAR') && c.includes('grafik-sutki-cherez-troe'));
const genFile = genFiles[0];
if (!genFile) { console.error('❌ Генератор (файл с PATTERNS и shiftType) не найден'); process.exit(1); }
console.log('📄 Генератор: ' + path.relative(here, genFile));

let s = fs.readFileSync(genFile, 'utf8');
const sCRLF = s.includes('\r\n');
if (sCRLF) s = s.replace(/\r\n/g, '\n');
const before = s;
let okAll = true;

// ── 1. Стили таблиц и h3 в общий CSS ──
{
  const res = rep(s, 'CSS: стили таблиц', 'th{background:#f1f5f9',
    'footer{padding:32px 0 48px;border-top:1px solid #e2e8f0;margin-top:48px;text-align:center}',
    `.tbl{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin:16px 0}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:9px 12px;text-align:left;border-top:1px solid #e2e8f0;color:#334155}
th{background:#f1f5f9;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;border-top:none}
h3{margin:24px 0 8px}
footer{padding:32px 0 48px;border-top:1px solid #e2e8f0;margin-top:48px;text-align:center}`);
  s = res.text; okAll = okAll && res.ok;
}

// ── 2. Хелперы контентных страниц + защита shiftType ──
const HELPERS = `// ── Контентные страницы (kind: "content") ──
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

`;
const STEP2_OLD = 'function shiftType(p, date) {';
const STEP2_NEW = HELPERS + '\nfunction shiftType(p, date) {\n  if (p.kind === "content") return "O";';
{
  const res = rep(s, 'Хелперы + защита shiftType', 'function statCard(', STEP2_OLD, STEP2_NEW);
  s = res.text; okAll = okAll && res.ok;
}

// ── 3. Новые PATTERNS: 4/2, 3/2 и три контентные ──
const STEP3_OLD = `      "Удобен для пар смен: пока одна команда на вахте 5 дней, вторая отдыхает."
    ] },
];`;
const STEP3_NEW = `      "Удобен для пар смен: пока одна команда на вахте 5 дней, вторая отдыхает."
    ] },` + `
  { slug: "grafik-4-2", cycle: "4/2", kind: "cycle", work: 4, off: 2, hours: 8,
    name: "График смен 4/2",
    title: "График смен 4/2 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 4/2 на {Y} год: смены, часы, переработки. Рассчитайте зарплату онлайн и выгрузите в Excel.",
    intro: "Четыре рабочих дня через два выходных — непрерывный цикл с плавающими выходными. При 8-часовых сменах выработка близка к норме 40-часовой недели.",
    features: [
      "Цикл 6 дней: в месяце выходит в среднем 20 смен по 8 часов.",
      "Выходные смещаются по календарю — планируйте личные дела по таблице ниже.",
      "Переработки относительно нормы считаются калькулятором автоматически."
    ] },
  { slug: "grafik-3-2", cycle: "3/2", kind: "cycle", work: 3, off: 2, hours: 8,
    name: "График смен 3/2",
    title: "График смен 3/2 на {Y} год — календарь и количество смен",
    desc: "Календарь графика смен 3/2 на {Y} год: сколько смен в месяце, часов за год. Онлайн-расчёт зарплаты и выгрузка в Excel.",
    intro: "Три рабочих дня через два выходных — пятидневный цикл со скользящими выходными. При 8-часовых сменах в месяц выходит около 18 смен и 146 часов.",
    features: [
      "Цикл 5 дней: в месяце выходит в среднем 18 смен по 8 часов.",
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
    // В декабре 2027 продублируйте этот блок со slug grafik-na-2028
    name: "График на 2027 год",
    h1: "График смен на 2027 год: календари всех циклов",
    title: "График смен на 2027 год — календари всех циклов смен",
    desc: "Календари графика смен на 2027 год: 2/2, 3/3, 4/4, сутки через трое и другие циклы. Сколько смен в месяц и за год. Стройте свой график онлайн.",
    intro: "Выберите свой цикл — под ним годовой календарь смен со стартом 1 января 2027 года (это пятница). Своя дата старта задаётся в калькуляторе: он расставит смены на любой период и выгрузит график в Excel.",
    statsHtml: statCard("Циклов в каталоге", 15, "blue") + statCard("Старт календарей", "1 января") + statCard("Выгрузка", "Excel") + ctaCard("/calc?start=2027-01-01"),
    content: contentNa2027 },
];`;
{
  const res = rep(s, 'PATTERNS: 4/2, 3/2, три контентные', 'slug: "grafik-na-2027"', STEP3_OLD, STEP3_NEW);
  s = res.text; okAll = okAll && res.ok;
}

// ── 4. H1 с поддержкой p.h1 ──
{
  const res = rep(s, 'pageHtml: H1', 'p.h1 ||',
    '  <h1>${p.name} на ${YEAR} год: календарь и сколько смен</h1>',
    '  <h1>${p.h1 || (p.name + " на " + YEAR + " год: календарь и сколько смен")}</h1>');
  s = res.text; okAll = okAll && res.ok;
}
// ── 4. H1 с поддержкой p.h1 ──
{
  const res = rep(s, 'pageHtml: H1', 'p.h1 ||',
    '  <h1>${p.name} на ${YEAR} год: календарь и сколько смен</h1>',
    '  <h1>${p.h1 || (p.name + " на " + YEAR + " год: календарь и сколько смен")}</h1>');
  s = res.text; okAll = okAll && res.ok;
}

// ── 5. Блок статистики: своя ветка для content ──
{
  const res = rep(s, 'pageHtml: блок статистики', 'p.kind === "content" ? p.statsHtml',
    `  const stats = cards.map(c => \`<div class="card"><div class="lbl">\${c.lbl}</div><div class="val \${c.cls || ""}">\${c.val}</div></div>\`).join("")
    + \`<div class="card"><div class="lbl">Свой график?</div><a class="btn" href="/calc?cycle=\${p.cycle}&start=\${YEAR}-01-01">Рассчитать зарплату →</a></div>\`;`,
    `  const cta = \`<div class="card"><div class="lbl">Свой график?</div><a class="btn" href="/calc?cycle=\${p.cycle}&start=\${YEAR}-01-01">Рассчитать зарплату →</a></div>\`;
  const stats = p.kind === "content" ? p.statsHtml : cards.map(c => \`<div class="card"><div class="lbl">\${c.lbl}</div><div class="val \${c.cls || ""}">\${c.val}</div></div>\`).join("") + cta;`);
  s = res.text; okAll = okAll && res.ok;
}

// ── 6. Календарь+легенда — только для цикловых ──
{
  const res = rep(s, 'pageHtml: календарь/контент', 'p.content ? p.content()',
    `  <h2>Календарь на \${YEAR} год (старт цикла — 1 января)</h2>
  <div class="months">\${MONTHS.map((_, m) => monthHtml(p, m)).join("\\n")}</div>
  <div class="note">
    <span><span class="dot" style="background:#3b82f6"></span>Рабочий день\${p.is24 ? " (сутки)" : ""}</span>
    \${night ? '<span><span class="dot" style="background:#1e293b"></span>Ночная смена</span>' : ""}
    <span><span class="dot" style="background:#f1f5f9;border:1px solid #e2e8f0"></span>Выходной</span>
  </div>`,
    `  \${p.content ? p.content() : \`<h2>Календарь на \${YEAR} год (старт цикла — 1 января)</h2>
  <div class="months">\${MONTHS.map((_, m) => monthHtml(p, m)).join("\\n")}</div>
  <div class="note">
    <span><span class="dot" style="background:#3b82f6"></span>Рабочий день\${p.is24 ? " (сутки)" : ""}</span>
    \${night ? '<span><span class="dot" style="background:#1e293b"></span>Ночная смена</span>' : ""}
    <span><span class="dot" style="background:#f1f5f9;border:1px solid #e2e8f0"></span>Выходной</span>
  </div>\`}`);
  s = res.text; okAll = okAll && res.ok;
}

// ── 7. Блок «Особенности» — только для цикловых ──
{
  const res = rep(s, 'pageHtml: блок «Особенности»', 'p.features ? `<h2>Особенности',
    `  <h2>Особенности графика \${p.name.replace(/^График (смен )?/, '')}</h2>
  <p>Этот формат удобно применять для команд, где требуется предсказуемый ритм работы и равномерное распределение нагрузки. График позволяет планировать выходные заранее и легко просчитывать бюджет на оплату труда. Используйте онлайн-калькулятор, чтобы подстроить параметры под свою команду.</p>
  <ul>\${p.features.map(f => \`<li>\${f.replace(/\\{Y\\}/g, YEAR)}</li>\`).join("")}</ul>
  <p>Читайте также: <a href="/blog/skolko-smen-v-mesyace-pri-grafike-2-2">Сколько смен при графике 2/2</a> и <a href="/blog/kakoi-grafik-smen-vybrat">Какой график смен выбрать</a>.</p>`,
    `  \${p.features ? \`<h2>Особенности графика \${p.name.replace(/^График (смен )?/, '')}</h2>
  <p>Этот формат удобно применять для команд, где требуется предсказуемый ритм работы и равномерное распределение нагрузки. График позволяет планировать выходные заранее и легко просчитывать бюджет на оплату труда. Используйте онлайн-калькулятор, чтобы подстроить параметры под свою команду.</p>
  <ul>\${p.features.map(f => \`<li>\${f.replace(/\\{Y\\}/g, YEAR)}</li>\`).join("")}</ul>
  <p>Читайте также: <a href="/blog/skolko-smen-v-mesyace-pri-grafike-2-2">Сколько смен при графике 2/2</a> и <a href="/blog/kakoi-grafik-smen-vybrat">Какой график смен выбрать</a>.</p>\` : ""}`);
  s = res.text; okAll = okAll && res.ok;
}

// ── 8. Лог в консоли ──
{
  const res = rep(s, 'Консольный лог', 'контент-страница',
    'const kindLabel = p.is24 ? "сутки" : (p.seq?.includes("N") ? "с ночными" : "дневные");',
    'const kindLabel = p.kind === "content" ? "контент-страница" : (p.is24 ? "сутки" : (p.seq?.includes("N") ? "с ночными" : "дневные"));');
  s = res.text; okAll = okAll && res.ok;
}

// ── Сохранение с резервной копией ──
if (sCRLF) s = s.replace(/\n/g, '\r\n');
if (s !== fs.readFileSync(genFile, 'utf8')) {
  fs.copyFileSync(genFile, genFile + '.bak');
  fs.writeFileSync(genFile, s, 'utf8');
  console.log('💾 Сохранено: ' + genFile + ' (копия до правок: ' + genFile + '.bak)');
} else {
  console.log('ℹ️ Изменений нет');
}
if (!okAll) {
  console.warn('\n⚠️ Часть шагов не применилась — пришли вывод консоли, поправлю якоря.');
} else {
  console.log('\n🏁 Готово. Дальше:');
  console.log('   1. npm run build');
  console.log('   2. Проверить: public/grafik-4-2 (244 смены), public/grafik-3-2 (219), public/grafik-12-chasov, public/nochnye-smeny, public/grafik-na-2027');
  console.log('   3. Чипсы на старых страницах пополнятся автоматически, sitemap обновится (18 grafik-URL)');
}
