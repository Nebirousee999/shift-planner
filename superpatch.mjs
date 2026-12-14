// superpatch-calc-from-norma-v4.mjs
// Полный патч с нуля:
//   1. metrika.ts — trackCalcEnter(campaign) без дедупа
//   2. CalculatorPage.tsx — импорты + useEffect
//   3. generate-grafik-pages.mjs — счётчик Метрики + UTM/yclid на /calc
//   4. frontend/public/**/norma-*/index.html — то же

import fs from 'fs';
import path from 'path';

const METRIKA   = 'frontend/src/lib/metrika.ts';
const CALC      = 'frontend/src/pages/CalculatorPage.tsx';
const GENERATOR = 'scripts/generate-grafik-pages.mjs';
const STATIC_DIR = 'frontend/public';
const COUNTER_ID = '114078577';

let errors = 0;
const fail = (msg) => { console.error(`✗ ${msg}`); errors++; };
const warn = (msg) => console.warn(`⚠ ${msg}`);
const ok   = (msg) => console.log(`✓ ${msg}`);
const skip = (msg) => console.log(`⏭ ${msg}`);

// ─── 0. Проверка сигнатуры trackEvent (warning, не блокирует) ───
{
  if (!fs.existsSync(METRIKA)) {
    fail(`metrika.ts не найден: ${METRIKA}`);
  } else {
    const src = fs.readFileSync(METRIKA, 'utf8');
    const m = src.match(/ym\([^)]*"reachGoal"[^)]*\)/);
    const hasParams = !!(m && /"reachGoal"[^)]*,[^)]*,/.test(m[0]));
    if (hasParams) {
      ok('metrika.ts: trackEvent передаёт params в ym(..., "reachGoal", ...)');
    } else {
      warn('metrika.ts: НЕ удалось подтвердить, что params уходит в ym(..., "reachGoal", name, params). Проверьте глазами — иначе { campaign } молча потеряется и разбивки по группам не будет. Найденное: ' + (m ? m[0] : '<нет ym(... "reachGoal" ...) в файле>'));
    }
  }
}

// ─── 1. metrika.ts: trackCalcEnter (без дедупа) ──────────────────
{
  let content = fs.readFileSync(METRIKA, 'utf8');

  const simpleFn = `export const trackCalcEnter = (campaign: string) => {
  // Без дедупа: reachGoal в рамках одного визита Метрика считает один раз,
  // а дедуп по sessionStorage занижал бы повторные заходы из объявления.
  trackEvent("calc_from_norma", { campaign });
};`;

  // Случай A: есть старая версия с дедупом — заменяем
  if (content.includes('tracked_calc_from_norma_')) {
    const oldFnRegex = /export const trackCalcEnter\s*=\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\};/;
    if (oldFnRegex.test(content)) {
      content = content.replace(oldFnRegex, simpleFn);
      fs.writeFileSync(METRIKA, content, 'utf8');
      ok('metrika.ts: trackCalcEnter заменён на версию без дедупа');
    } else {
      fail('metrika.ts: найден маркер старой версии, но не удалось заменить функцию');
    }
  }
  // Случай B: функция есть без дедупа — skip
  else if (content.includes('export const trackCalcEnter')) {
    skip('metrika.ts: trackCalcEnter уже присутствует без дедупа');
  }
  // Случай C: функции нет — вставляем перед trackOnce
  else {
    const anchor = 'export const trackOnce';
    if (!content.includes(anchor)) {
      fail('metrika.ts: не найден якорь "export const trackOnce" для вставки');
    } else {
      const addition = `// Цель для трафика из рекламной кампании «Нормы».
// Срабатывает только при utm_campaign, начинающемся с norma.
${simpleFn}\n\n`;
      content = content.replace(anchor, addition + anchor);
      fs.writeFileSync(METRIKA, content, 'utf8');
      ok('metrika.ts: добавлена trackCalcEnter() без дедупа');
    }
  }
}

// ─── 2. CalculatorPage.tsx: импорт trackCalcEnter ────────────────
{
  let content = fs.readFileSync(CALC, 'utf8');

  const newImport = 'import { trackEvent, trackOnce, trackCalcEnter } from "../lib/metrika";';
  const oldImportRegex = /import\s*\{\s*trackEvent,\s*trackOnce\s*\}\s*from\s*"\.\.\/lib\/metrika";/;

  if (content.includes(newImport)) {
    skip('CalculatorPage.tsx: импорт trackCalcEnter уже есть');
  } else if (oldImportRegex.test(content)) {
    content = content.replace(oldImportRegex, newImport);
    fs.writeFileSync(CALC, content, 'utf8');
    ok('CalculatorPage.tsx: добавлен импорт trackCalcEnter');
  } else {
    fail('CalculatorPage.tsx: не найден импорт "trackEvent, trackOnce" из ../lib/metrika');
  }
}

// ─── 3. CalculatorPage.tsx: импорт useLocation ───────────────────
{
  let content = fs.readFileSync(CALC, 'utf8');

  const newRRImport = 'import { useNavigate, useLocation } from "react-router-dom";';
  const oldRRImportRegex = /import\s*\{\s*useNavigate\s*\}\s*from\s*"react-router-dom";/;

  if (content.includes(newRRImport)) {
    skip('CalculatorPage.tsx: useLocation уже импортирован');
  } else if (oldRRImportRegex.test(content)) {
    content = content.replace(oldRRImportRegex, newRRImport);
    fs.writeFileSync(CALC, content, 'utf8');
    ok('CalculatorPage.tsx: добавлен импорт useLocation');
  } else {
    fail('CalculatorPage.tsx: не найден импорт useNavigate из react-router-dom');
  }
}

// ─── 4. CalculatorPage.tsx: location + useEffect ─────────────────
{
  let content = fs.readFileSync(CALC, 'utf8');

  if (content.includes('trackCalcEnter(campaign)')) {
    skip('CalculatorPage.tsx: useEffect с trackCalcEnter уже вставлен');
  } else {
    const anchor = 'const navigate = useNavigate();';
    if (!content.includes(anchor)) {
      fail('CalculatorPage.tsx: не найден "const navigate = useNavigate();"');
    } else {
      const hasLocation = content.includes('const location = useLocation();');
      const useEffectBlock = `// Цель для трафика из рекламной кампании «Нормы».
  // Срабатывает только при utm_campaign, начинающемся с norma,
  // чтобы не смешивать с органикой и другими кампаниями.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const campaign = params.get("utm_campaign");
    if (campaign?.startsWith("norma")) {
      trackCalcEnter(campaign);
    }
  }, [location.search]);`;

      const insertion = hasLocation
        ? `\n\n  ${useEffectBlock}`
        : `\n  const location = useLocation();\n\n  ${useEffectBlock}`;

      content = content.replace(anchor, anchor + insertion);
      fs.writeFileSync(CALC, content, 'utf8');
      ok(`CalculatorPage.tsx: добавлен useEffect${hasLocation ? '' : ' + location'}`);
    }
  }
}

// ─── Общий блок для статических страниц ─────────────────────────
const COMBINED_BLOCK = `<!-- YM_COUNTER_START_${COUNTER_ID} -->
<script type="text/javascript">
(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
m[i].l=1*new Date();
for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
(window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
ym(${COUNTER_ID}, "init", {
  clickmap: true,
  trackLinks: true,
  accurateTrackBounce: true,
  webvisor: true,
  ecommerce: "dataLayer"
});
</script>
<noscript><div><img src="https://mc.yandex.ru/watch/${COUNTER_ID}" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
<!-- /YM_COUNTER_END -->

<!-- UTM_PROPAGATION_START -->
<script>
/* UTM_PROPAGATION: прокидывает utm_campaign=norma* и yclid на все ссылки /calc */
(function(){
  try {
    var u = new URLSearchParams(location.search);
    var campaign = u.get("utm_campaign");
    if (!campaign || campaign.indexOf("norma") !== 0) return;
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
<!-- /UTM_PROPAGATION_END -->`;

function stripOldBlocks(content) {
  content = content.replace(/\n?<!-- YM_COUNTER_START_\d+ -->[\s\S]*?<!-- \/YM_COUNTER_END -->/g, '');
  content = content.replace(/\n?<!-- UTM_PROPAGATION_START -->[\s\S]*?<!-- \/UTM_PROPAGATION_END -->/g, '');
  content = content.replace(/\n?<script>\s*\/\* UTM_PROPAGATION:[\s\S]*?<\/script>/g, '');
  return content;
}

function injectBlock(content, label) {
  const matches = content.match(/<\/body>(\s*)<\/html>/g) || [];
  if (matches.length === 0) {
    fail(`${label}: не найден "</body>...</html>"`);
    return { content, count: 0 };
  }
  return {
    content: content.replace(/<\/body>(\s*)<\/html>/g, COMBINED_BLOCK + '\n</body>$1</html>'),
    count: matches.length,
  };
}

// ─── 5. generate-grafik-pages.mjs ────────────────────────────────
{
  if (!fs.existsSync(GENERATOR)) {
    skip(`generate-grafik-pages.mjs не найден (${GENERATOR})`);
  } else {
    let content = fs.readFileSync(GENERATOR, 'utf8');
    content = stripOldBlocks(content);
    const { content: injected, count } = injectBlock(content, 'generate-grafik-pages.mjs');
    if (count > 0) {
      fs.writeFileSync(GENERATOR, injected, 'utf8');
      ok(`generate-grafik-pages.mjs: блок вставлен в ${count} шаблон(ов)`);
    }
  }
}

// ─── 6. Статические HTML норм ────────────────────────────────────
{
  if (!fs.existsSync(STATIC_DIR)) {
    fail(`Директория ${STATIC_DIR} не найдена`);
  } else {
    const normFiles = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name === 'index.html' && full.includes('norma-rabochego-vremeni')) normFiles.push(full);
      }
    };
    walk(STATIC_DIR);

    if (normFiles.length === 0) {
      skip('Статические HTML норм: не найдено (запустите generate-grafik-pages.mjs и повторите v4)');
    } else {
      let updated = 0, failed = 0;
      for (const file of normFiles) {
        let html = fs.readFileSync(file, 'utf8');
        html = stripOldBlocks(html);
        const { content: injected, count } = injectBlock(html, file);
        if (count > 0) { fs.writeFileSync(file, injected, 'utf8'); updated++; }
        else failed++;
      }
      ok(`Статические HTML: обновлено ${updated}/${normFiles.length} файл(ов)`);
      if (failed > 0) fail(`Статические HTML: ${failed} без точки инъекции`);
    }
  }
}

// ─── Итог ────────────────────────────────────────────────────────
if (errors > 0) {
  console.error(`\n❌ Завершено с ошибками: ${errors}.`);
  process.exit(1);
}

console.log('\n✅ Готово.\n');
console.log('Пересоберите фронтенд:');
console.log('   cd frontend && npm run build');
console.log('Задеплойте:');
console.log('   bash deploy.sh\n');
console.log('━━━ Проверка после деплоя ━━━\n');
console.log('1. Счётчик на посадочной:');
console.log('   https://shift-planner.ru/norma-rabochego-vremeni-yanvar-2027/?utm_source=yandex&utm_medium=cpc&utm_campaign=norma_jan2027&yclid=TEST123');
console.log('   DevTools → Network → должен быть запрос к mc.yandex.ru/metrika/tag.js\n');
console.log('2. Пропагация на CTA:');
console.log('   Inspect любой <a href="/calc..."> — href станет /calc?month=...&utm_campaign=norma_jan2027&yclid=TEST123\n');
console.log('3. Цель в Метрике:');
console.log('   Отчёты → Конверсии → calc_from_norma с параметром campaign=norma_jan2027\n');
console.log('━━━ Обязательно вручную (вне кода) ━━━\n');
console.log('• Метрика: Настройки → Цели → «JavaScript-событие», идентификатор calc_from_norma');
console.log('• Директ: UTM в объявлениях групп «Нормы» (utm_campaign=norma_jan2027 / norma_dec2026 / norma_2027 / norma_2026 / norma_common)');
console.log('• yclid Директ добавляет сам');