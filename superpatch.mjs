import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const filePath = path.join(__dirname, 'frontend', 'scripts', 'prerender.mjs');

if (!fs.existsSync(filePath)) {
  console.error(`❌ Не найден файл: ${filePath}`);
  process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf8');
let changed = 0;

// 1. networkidle0 → networkidle2 и таймаут 45s → 90s
const from1 = 'waitUntil: "networkidle0", timeout: 45000';
const to1   = 'waitUntil: "networkidle2", timeout: 90000';

if (content.includes(to1) && !content.includes(from1)) {
  console.log('ℹ️  Уже пропатчено: networkidle2 + 90s');
} else if (content.includes(from1)) {
  content = content.split(from1).join(to1);
  changed++;
  console.log('✅ Навигация: networkidle2, таймаут 90 секунд');
} else {
  console.warn('⚠️  Фрагмент навигации не найден — пришлите строку page.goto целиком');
}

// 2. Ретрай: если страница не отрендерилась, пробуем ещё раз перед тем, как сдаться
const from2 = '  } catch (e) {\n    console.error(`[prerender]   ✗ error on ${route}:`, e.message);\n    errors++;\n  }';
const to2 = [
  '  } catch (e) {',
  '    console.warn(`[prerender]   ↺ retry ${route} (${e.message})`);',
  '    try {',
  '      await page.goto(url, { waitUntil: "networkidle2", timeout: 120000 });',
  '      await new Promise((r) => setTimeout(r, 800));',
  '',
  '      let html = await page.content();',
  '      html = html.replace(/http:\\/\\/127\\.0\\.0\\.1:\\d+/g, "");',
  '      html = html.replace(/<script[^>]*src="https:\\/\\/mc\\.yandex\\.ru\\/metrika\\/tag_phono\\.js"[^>]*><\\/script>/g, "");',
  '      html = html.replace(/<div class="fixed bottom-4 left-4 right-4[^>]*>[\\s\\S]*?<\\/div><\\/div><\\/div>/g, "");',
  '',
  '      const targetDir = route === "/" ? DIST : join(DIST, route);',
  '      await mkdir(targetDir, { recursive: true });',
  '      await writeFile(join(targetDir, "index.html"), html, "utf8");',
  '      console.log(`[prerender]   ✓ saved on retry: ${route}/index.html`);',
  '    } catch (e2) {',
  '      console.error(`[prerender]   ✗ error on ${route}:`, e2.message);',
  '      errors++;',
  '    }',
  '  }',
].join('\n');

if (content.includes(to2)) {
  console.log('ℹ️  Уже пропатчено: ретрай');
} else if (content.includes(from2)) {
  content = content.replace(from2, to2);
  changed++;
  console.log('✅ Добавлен ретрай для упавших страниц');
} else {
  console.warn('⚠️  Блок catch не найден — проверьте формат файла (отступы могли отличаться)');
}

if (changed > 0) {
  fs.copyFileSync(filePath, filePath + '.bak');
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`💾 Обновлён: ${filePath}`);
} else {
  console.log('ℹ️  Изменения не требуются.');
}
