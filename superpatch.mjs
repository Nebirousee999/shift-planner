import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend/scripts/prerender.mjs');

if (!fs.existsSync(filePath)) {
  console.error(`❌ Файл не найден: ${filePath}`);
  process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf8');
let modified = false;

// ─── 1. Основной путь ───
const searchMain = `await page.goto(url, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 800));`;

const replaceMain = `await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    try {
      await page.waitForFunction(() => (document.getElementById('root')?.children.length ?? 0) > 0, { timeout: 15000 });
    } catch { console.warn(\`[prerender] \${route}: root не наполнился за 15 с\`); }`;

if (content.includes(searchMain)) {
  content = content.replace(searchMain, replaceMain);
  modified = true;
  console.log('✅ Основной путь: заменено на waitForFunction (15 с)');
} else {
  console.warn('⚠️ Не найден блок ожидания в основном пути.');
}

// ─── 2. Retry путь ───
const searchRetry = `await page.goto(url, { waitUntil: "networkidle2", timeout: 120000 });
      await new Promise((r) => setTimeout(r, 800));`;

const replaceRetry = `await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      try {
        await page.waitForFunction(() => (document.getElementById('root')?.children.length ?? 0) > 0, { timeout: 30000 });
      } catch { console.warn(\`[prerender] \${route}: root не наполнился за 30 с (retry)\`); }`;

if (content.includes(searchRetry)) {
  content = content.replace(searchRetry, replaceRetry);
  modified = true;
  console.log('✅ Retry путь: заменено на waitForFunction (30 с)');
} else {
  console.warn('⚠️ Не найден блок ожидания в retry пути.');
}

if (modified) {
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`💾 Файл сохранен: ${filePath}`);
  console.log('🎉 Оба блока ожидания заменены на waitForFunction с проверкой children.length.');
} else {
  console.log('⏩ Изменения не применены. Возможно, файл уже обновлен.');
}