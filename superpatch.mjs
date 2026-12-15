// superpatch-tracking-js.mjs
// Добавляет TRACKING_JS в генератор статических страниц
// и вставляет ${TRACKING_JS} в четыре шаблона (pageHtml, normHtml, hubHtml, yearHtml)

import fs from 'fs';

const GENERATOR = 'scripts/generate-grafik-pages.mjs';
let content = fs.readFileSync(GENERATOR, 'utf8');

let errors = 0;
const fail = (msg) => { console.error(`✗ ${msg}`); errors++; };
const ok   = (msg) => console.log(`✓ ${msg}`);
const skip = (msg) => console.log(`⏭ ${msg}`);

// ── 1. Объявление TRACKING_JS ─────────────────────────────────────
{
  const alreadyDeclared = /const TRACKING_JS\s*=/.test(content);
  if (alreadyDeclared) {
    skip('TRACKING_JS уже объявлена');
  } else {
    const anchor = '// ── Контентные страницы (kind: "content") ──';
    const idx = content.indexOf(anchor);
    if (idx === -1) {
      fail('Не найден якорь "// ── Контентные страницы (kind: "content") ──"');
    } else {
      // Собираем блок через массив строк, чтобы не мучиться с экранированием
      // backtick-ов внутри template literal.
      const declaration = [
        '// ── События Метрики для кластера норм ──',
        'const TRACKING_JS = `',
        '<script>',
        '(function(){',
        '  function goal(name, params){',
        '    try {',
        '      if (typeof window.ym === "function") window.ym(114078577, "reachGoal", name, params);',
        '    } catch(e) {}',
        '  }',
        '  document.querySelectorAll(\'a[href^="/calc"]\').forEach(function(a){',
        '    a.addEventListener(\'click\', function(){ goal("norm_calc_click", { page: location.pathname }); });',
        '  });',
        '  var hrs = document.getElementById(\'hrs\');',
        '  var mailBtn = document.querySelector(\'.mailform .btn\');',
        '  if (hrs) hrs.addEventListener(\'input\', function(){',
        '    if (hrs.value && !isNaN(parseFloat(hrs.value))) goal("norm_widget_used");',
        '  });',
        '  if (mailBtn) mailBtn.addEventListener(\'click\', function(){ goal("norm_mailform_click"); });',
        '})();',
        '</script>`;',
        '',
        '',
      ].join('\n');
      content = content.slice(0, idx) + declaration + content.slice(idx);
      ok('TRACKING_JS объявлена перед "// ── Контентные страницы"');
    }
  }
}

// ── 2. Вставка ${TRACKING_JS} в четыре шаблона ────────────────────
{
  const oldAnchor = '<!-- /UTM_PROPAGATION_END -->\n</body>';
  const newAnchor = '<!-- /UTM_PROPAGATION_END -->\n${TRACKING_JS}\n</body>';

  const countOld = content.split(oldAnchor).length - 1;
  const countNew = content.split(newAnchor).length - 1;

  if (countOld === 0 && countNew === 0) {
    fail('Не найдено вхождений "<!-- /UTM_PROPAGATION_END -->\\n</body>" для вставки');
  } else if (countOld === 0) {
    skip(`Все ${countNew} шаблонов уже содержат \${TRACKING_JS}`);
  } else {
    content = content.split(oldAnchor).join(newAnchor);
    ok(`Вставлено \${TRACKING_JS} в ${countOld} шаблон(ов) (было ${countNew}, стало ${countNew + countOld})`);
  }
}

// ── 3. Финальная проверка ─────────────────────────────────────────
{
  const finalCount = content.split('${TRACKING_JS}').length - 1;
  if (finalCount !== 4) {
    fail(`Ожидалось 4 вставки \${TRACKING_JS}, найдено ${finalCount}`);
  } else {
    ok('Проверка: 4 вставки ${TRACKING_JS} на месте');
  }
}

if (errors > 0) {
  console.error(`\n❌ Завершено с ошибками: ${errors}`);
  process.exit(1);
}

fs.writeFileSync(GENERATOR, content, 'utf8');

console.log('\n✅ Готово.\n');
console.log('Что дальше:');
console.log('  1. Перегенерировать статику: node scripts/generate-grafik-pages.mjs');
console.log('  2. Проверить:');
console.log('     grep -c "TRACKING_JS" scripts/generate-grafik-pages.mjs                                # 5');
console.log('     grep -c "norm_calc_click" frontend/public/norma-rabochego-vremeni-yanvar-2027/index.html  # 1');
console.log('     grep -c "norm_calc_click" frontend/public/norma-rabochego-vremeni/index.html              # 1');
console.log('     grep -c "norm_calc_click" frontend/public/norma-rabochego-vremeni-2026/index.html         # 1');
console.log('     grep -c "norm_calc_click" frontend/public/grafik-2-2/index.html                           # 1');
console.log('');
console.log('  3. Собрать и задеплоить:');
console.log('     cd frontend && npm run build && cd .. && bash deploy.sh');
console.log('');
console.log('━━━ Обязательно вручную в Метрике ━━━');
console.log('Настройки → Цели → JavaScript-событие, создать три цели:');
console.log('  • norm_calc_click');
console.log('  • norm_widget_used');
console.log('  • norm_mailform_click');
console.log('');
console.log('Без создания целей в интерфейсе события будут отправляться, но не попадут');
console.log('в отчёты «Конверсии» и в Директ.');
console.log('');
console.log('━━━ Нюанс про /grafik-* ─━━');
console.log('norm_calc_click будет срабатывать и на графика-страницах (там тоже есть');
console.log('ссылки на /calc). В отчёте по параметру page увидите все источники:');
console.log('  page = /norma-rabochego-vremeni-yanvar-2027/');
console.log('  page = /grafik-2-2/');
console.log('  page = /norma-rabochego-vremeni/  (хаб)');
console.log('Если нужно ограничить только нормами — добавлю фильтр по location.pathname.');