import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend', 'src', 'lib', 'demoDocx.ts');

if (!fs.existsSync(filePath)) {
  console.error(`❌ Не найден файл: ${filePath}`);
  process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf8');

// Находим ровно те два места, где blank(1) лежит в массиве без спреда:
// строка вида "    blank(1)," или "      blank(1)," — с отступом и запятой,
// но НЕ строка "    ...blank(1)," (спред уже стоит).
const from = /^( +)blank\(1\),$/gm;
const to = '$1...blank(1),';

let changed = 0;
content = content.replace(from, (match, indent) => {
  changed++;
  return `${indent}...blank(1),`;
});

if (changed === 0) {
  console.log('ℹ️  Изменения не требуются — спред уже стоит везде.');
} else {
  fs.copyFileSync(filePath, filePath + '.bak');
  console.log(`🗄️  Бэкап: ${filePath}.bak`);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`💾 Заменено мест: ${changed} (ожидалось 2 — строки 133 и 172)`);
}

console.log('✅ Готово. Запусти: cd frontend && npm run build');
