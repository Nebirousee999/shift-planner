import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const normalizeLF = (s) => s.replace(/\r\n/g, "\n");

function patchFile(relPath, replacements) {
  const filePath = resolve(process.cwd(), relPath);
  if (!existsSync(filePath)) {
    console.error(`✗ Файл не найден: ${relPath}`);
    process.exit(1);
  }

  const raw = readFileSync(filePath, "utf8");
  const hadCRLF = raw.includes("\r\n");
  let content = normalizeLF(raw);
  let applied = 0;

  for (const [from, to] of replacements) {
    const before = content;
    // Используем функцию замены, чтобы символы $ в строке замены не интерпретировались как спецсимволы JS
    content = content.replace(from, () => to);
    
    if (content === before) {
      console.error(`✗ Паттерн не найден в ${relPath}:`);
      console.error(from);
      process.exit(1);
    }
    applied++;
  }

  const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
  writeFileSync(filePath, finalContent, "utf8");
  console.log(`✓ ${relPath} — применено замен: ${applied}`);
}

patchFile("scripts/generate-grafik-pages.mjs", [
  // 1. Заменяем функцию getYearStats целиком (добавляем 36/24 часа и список сокращённых дней)
  [
    /function getYearStats\(year\) \{[\s\S]*?return \{ totalNorm: Math\.round\(totalNorm \* 10\) \/ 10, totalWorkDays, totalShortDays \};\s*\}/,
    `const MONTHS_GENITIVE = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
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
      const dateStr = \`\${year}-\${String(m+1).padStart(2, '0')}-\${String(d).padStart(2, '0')}\`;
      const dow = new Date(Date.UTC(year, m, d)).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (off.has(dateStr)) continue;
      totalWorkDays++;
    }
  }
  const statutory = new Set(STATUTORY_HOLIDAYS.map(md => \`\${year}-\${md}\`));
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
      shortDaysList.push(\`\${cur.getUTCDate()} \${MONTHS_GENITIVE[cur.getUTCMonth()]}\`);
    }
  }
  const totalShortDays = shortDaysList.length;
  return { totalNorm: Math.round(totalNorm * 10) / 10, totalNorm36: Math.round(totalNorm36 * 10) / 10, totalNorm24: Math.round(totalNorm24 * 10) / 10, totalWorkDays, totalShortDays, shortDaysList };
}`
  ],

  // 2. JSON-LD FAQ (40-часовка)
  [
    /"text": "В 2026 году — 1970 часов при 247 рабочих днях, в 2027 году — 1970 часов при 247 рабочих днях\. Совпадение цифр не ошибка: количество рабочих дней в обоих годах одинаковое\."/g,
    `"text": "В 2026 году — \${YEAR_STATS_2026.totalNorm} часов при \${YEAR_STATS_2026.totalWorkDays} рабочих днях, в 2027 году — \${YEAR_STATS_2027.totalNorm} часов при \${YEAR_STATS_2027.totalWorkDays} рабочих днях. Совпадение цифр не ошибка: количество рабочих дней в обоих годах одинаковое."`
  ],

  // 3. JSON-LD FAQ (36/24-часовка)
  [
    /"text": "При 36-часовой неделе норма дня — 7,2 часа, при 24-часовой — 4,8 часа\. Годовые нормы — 1772,8 и 1181,8 часа\. Сокращённые предпраздничные дни уменьшают норму на 1 час независимо от продолжительности недели\."/g,
    `"text": "При 36-часовой неделе норма дня — 7,2 часа, при 24-часовой — 4,8 часа. Годовые нормы: \${String(YEAR_STATS_2026.totalNorm36).replace('.', ',')} и \${String(YEAR_STATS_2026.totalNorm24).replace('.', ',')} часа. Сокращённые предпраздничные дни уменьшают норму на 1 час независимо от продолжительности недели."`
  ],

  // 4. Таблица на хабе (годы)
  [
    /<tr><td>В год 2026<\/td><td class="num">[^<]*<\/td><td class="num">[^<]*<\/td><td class="num">[^<]*<\/td><\/tr>\s*<tr><td>В год 2027<\/td><td class="num">[^<]*<\/td><td class="num">[^<]*<\/td><td class="num">[^<]*<\/td><\/tr>/g,
    `      <tr><td>В год 2026</td><td class="num">\${YEAR_STATS_2026.totalNorm} ч</td><td class="num">\${String(YEAR_STATS_2026.totalNorm36).replace('.', ',')} ч</td><td class="num">\${String(YEAR_STATS_2026.totalNorm24).replace('.', ',')} ч</td></tr>
      <tr><td>В год 2027</td><td class="num">\${YEAR_STATS_2027.totalNorm} ч</td><td class="num">\${String(YEAR_STATS_2027.totalNorm36).replace('.', ',')} ч</td><td class="num">\${String(YEAR_STATS_2027.totalNorm24).replace('.', ',')} ч</td></tr>`
  ],

  // 5. OG-теги на годовые страницы
  [
    /<link rel="canonical" href="https:\/\/shift-planner\.ru\/norma-rabochego-vremeni-\$\{year\}\/">/g,
    `<link rel="canonical" href="https://shift-planner.ru/norma-rabochego-vremeni-\${year}/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Норма рабочего времени в \${year} году: \${stats.totalNorm} часов — таблица по месяцам">
  <meta property="og:description" content="Норма часов в \${year} году: \${stats.totalNorm} ч при 40-часовой неделе, \${stats.totalWorkDays} рабочих дней. Таблица по месяцам с праздниками и сокращёнными днями.">
  <meta property="og:url" content="https://shift-planner.ru/norma-rabochego-vremeni-\${year}/">
  <meta property="og:image" content="https://shift-planner.ru/og-cover.png">
  <meta property="og:site_name" content="Планировщик смен">`
  ],

  // 6. Итоги, сокращённые дни, CTA на годовых страницах
  [
    /<\/table>\s*<div class="info"><span class="t">Как считается норма<\/span>/g,
    `  <tr style="font-weight:700; background:#f1f5f9;">
      <td>Итого за \${year} год</td>
      <td>\${stats.totalNorm}</td>
      <td>\${String(stats.totalNorm36).replace('.', ',')}</td>
      <td>\${String(stats.totalNorm24).replace('.', ',')}</td>
    </tr>
  </table>
  
  <p style="margin-top:20px; font-size:15px; color:#334155;"><b>Сокращённые дни:</b> \${stats.shortDaysList.join(', ')}.</p>
  <p style="margin-top:10px; font-size:15px;"><a href="/norma-rabochego-vremeni-\${year === 2026 ? 2027 : 2026}/" style="color:#2563eb; font-weight:600;">Смотрите также: норма рабочего времени на \${year === 2026 ? 2027 : 2026} год →</a></p>

  <div class="cta-box" style="margin:28px 0; border:2px solid #16a34a; border-radius:16px; padding:24px; background:#fff;">
    <b>Сверьте свой график с нормой \${year} года.</b> Введите свой график — калькулятор покажет часы, переработки и ночные доплаты.
    <p style="margin-top:12px;"><a class="btn green" href="/calc" style="display:inline-block; background:#16a34a; color:#fff; font-weight:600; padding:14px 28px; border-radius:12px; text-decoration:none;">Рассчитать свой график →</a></p>
  </div>
  
  <div class="info"><span class="t">Как считается норма</span>`
  ],

  // 7. Шрифт
  [
    /font-family:'PT Sans','Segoe UI',Arial,sans-serif;/g,
    `font-family:'Inter',system-ui,sans-serif;`
  ]
]);

console.log("\nПравка применена успешно.");