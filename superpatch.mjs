import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const nginxPath = path.join(__dirname, 'frontend/nginx.conf');

if (!fs.existsSync(nginxPath)) {
  console.error(`❌ Файл не найден: ${nginxPath}`);
  process.exit(1);
}

let content = fs.readFileSync(nginxPath, 'utf8');
let modified = false;

// Ищем блок location / и меняем try_files
const searchRegex = /location \/\s*\{\s*try_files \$uri \$uri\/ \/index\.html;\s*\}/;
const replaceStr = `location / {
        try_files $uri $uri/ /spa-shell.html;
    }`;

if (content.match(searchRegex)) {
  content = content.replace(searchRegex, replaceStr);
  modified = true;
  console.log('✅ Nginx config updated: /index.html -> /spa-shell.html');
} else {
  // Резервный поиск на случай других отступов
  const fallbackRegex = /location \/\s*\{[^}]*try_files \$uri \$uri\/ \/index\.html;[^}]*\}/;
  if (content.match(fallbackRegex)) {
    content = content.replace(fallbackRegex, replaceStr);
    modified = true;
    console.log('✅ Nginx config updated (fallback)');
  } else {
    console.warn('⚠️ Не найдена секция location / с try_files /index.html. Возможно, она уже обновлена.');
  }
}

if (modified) {
  fs.writeFileSync(nginxPath, content, 'utf8');
  console.log(`💾 Файл сохранен: ${nginxPath}`);
  console.log('🎉 Готово! Теперь Nginx будет отдавать чистый React-каркас (spa-shell.html) для всех страниц, и калькулятор заработает.');
} else {
  console.log('⏩ Изменения не применены.');
}