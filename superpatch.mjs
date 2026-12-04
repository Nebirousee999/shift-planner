import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend', 'scripts', 'prerender.mjs');

if (!fs.existsSync(filePath)) {
  console.error(`❌ Не найден файл: ${filePath}`);
  process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf8');

// Сломанная вставка из прошлого патча: после спреда осталась «висящая» {
const broken = 'puppeteer.launch({ ...(process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {}), { ';
const fixed  = 'puppeteer.launch({ ...(process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {}), ';

let count = 0;
while (content.includes(broken)) {
  content = content.replace(broken, fixed);
  count++;
}

if (count === 0) {
  console.log('ℹ️  Сломанных фрагментов не найдено — возможно, уже исправлено.');
} else {
  fs.copyFileSync(filePath, filePath + '.bak');
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✅ Исправлено мест: ${count}. Удалена лишняя "{" после спреда.`);
  console.log('💾 Обновлён: ' + filePath);
}
