import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend/src/pages/BlogArticlePage.tsx');

if (!fs.existsSync(filePath)) {
  console.error(`❌ Файл не найден: ${filePath}`);
  process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf8');
let modified = false;

// ─── 1. Патч для oplata-nochnyh-chasov-v-2026 ───
// Ищем фразу "А посчитать часы можно в"
const searchOplata = 'А посчитать часы можно в <Link to="/calc" className={linkClass}>калькуляторе графика смен</Link>';
const replaceOplata = 'Также вам может пригодиться <a href="/nochnye-smeny/" className={linkClass}>график ночных смен</a> для наглядного планирования. А посчитать часы можно в <Link to="/calc" className={linkClass}>калькуляторе графика смен</Link>';

if (content.includes(searchOplata)) {
  content = content.replace(searchOplata, replaceOplata);
  modified = true;
  console.log('✅ Исправлено: oplata-nochnyh-chasov-v-2026 (ссылка на nochnye-smeny)');
} else {
  console.warn('⚠️ Все еще не могу найти блок для oplata-nochnyh-chasov-v-2026. Попробуйте найти "А посчитать часы" вручную.');
}

// ─── 2. Патч для kak-sostavit-grafik-smen-na-mesyac ───
// Ищем фразу "Но помните: современные онлайн-планировщики"
const searchSostavit = 'Но помните: современные онлайн-планировщики делают то же самое';
const replaceSostavit = 'А для долгосрочного планирования посмотрите <a href="/grafik-na-2027/" className={linkClass}>график смен на год</a>. Но помните: современные онлайн-планировщики делают то же самое';

if (content.includes(searchSostavit)) {
  content = content.replace(searchSostavit, replaceSostavit);
  modified = true;
  console.log('✅ Исправлено: kak-sostavit-grafik-smen-na-mesyac (ссылка на 2027)');
} else {
  console.warn('⚠️ Все еще не могу найти блок для kak-sostavit-grafik-smen-na-mesyac. Попробуйте найти "Но помните: современные" вручную.');
}

if (modified) {
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`💾 Файл сохранен: ${filePath}`);
  console.log('🎉 Все 13 патчей перелинковки применены успешно!');
} else {
  console.log(`⏩ Изменения не применены. Возможно, они уже есть.`);
}