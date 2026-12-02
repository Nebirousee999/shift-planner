// patch-blog-fixes.mjs — правки статьи «Сверхурочные при сменном графике в 2026»
// Запуск из корня проекта: node patch-blog-fixes.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const selfPath = fileURLToPath(import.meta.url);

// ── Ищем файл статьи по содержимому ──
function findTarget(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findTarget(full);
      if (found) return found;
    } else if (/\.(tsx|jsx|ts|js)$/.test(entry.name) && full !== selfPath) {
      let content = '';
      try { content = fs.readFileSync(full, 'utf8'); } catch { continue; }
      if (content.includes('renderContent') && content.includes('sverhurochnye-pri-smennom-grafike-2026')) {
        return full;
      }
    }
  }
  return null;
}

const target = findTarget(path.join(here, 'frontend', 'src'));
if (!target) {
  console.error('❌ Файл статьи не найден в frontend/src — пришлите вывод, разберёмся');
  process.exit(1);
}
console.log(`📄 Цель: ${path.relative(here, target)}`);

const raw = fs.readFileSync(target, 'utf8');
const hadCRLF = raw.includes('\r\n');
let c = hadCRLF ? raw.replace(/\r\n/g, '\n') : raw;
let modified = false;

// Точное регулярное выражение с функцией-заменой (безопасно для $ и спецсимволов)
function applyRegex(name, re, replacement, alreadyMarker) {
  if (c.includes(alreadyMarker)) {
    console.log(`ℹ️ ${name} — уже применено, пропускаем`);
    return;
  }
  if (re.test(c)) {
    c = c.replace(re, () => replacement);
    modified = true;
    console.log(`✅ ${name}`);
  } else {
    console.warn(`⚠️ ${name} — фрагмент не найден, проверьте вручную`);
  }
}

// ─── 1. Условие 240 часов: добавить категорию гос/муниципальных совместителей ───
applyRegex(
  '240 часов: категория гос/муниципальных совместителей',
  /Без колдоговора лимит остаётся 120 часов\./,
  'Без колдоговора лимит остаётся 120 часов. Отдельно лимит 240 часов не применяется к сотрудникам гос- и муниципальных учреждений, занятым по внутреннему совместительству свыше ¼ нормы.',
  'внутреннему совместительству свыше ¼ нормы'
);

// ─── 2. Особые категории: три условия вместо двух + право на отказ ───
const NEW_KAT = `<p className={pClass}>Пенсионеры, предпенсионеры и работники с вредными условиями труда 3.1–3.2 класса могут привлекаться к сверхурочной работе свыше 120 часов в год только при одновременном выполнении трёх условий: есть письменное согласие работника, отсутствуют медицинские противопоказания и работник письменно ознакомлен со своим правом отказаться от такой работы. Отказ в этой ситуации не считается дисциплинарным проступком.</p>
            <p className={pClass}>Тем, у кого переработка за год превысила 120 часов, положен один оплачиваемый выходной в год для диспансеризации (новая часть ст. 185.1 ТК РФ).</p>`;
applyRegex(
  'Особые категории: три условия + диспансеризация',
  /<p className=\{pClass\}>Предпенсионеры[^<]*<\/p>/,
  NEW_KAT,
  'письменно ознакомлен со своим правом отказаться'
);

// ─── 3. Мелочь из чек-листа: заголовок паттерна 2/2 без привязки к году ───
applyRegex(
  'patternTitles: «2/2» без года',
  /График смен 2\/2: календарь на 2026 год/,
  'График смен 2/2: календарь и расчёт часов',
  'календарь и расчёт часов'
);

// ─── Контроль ───
if (c.includes('при наличии медицинского заключения')) {
  console.warn('⚠️ Осталась старая формулировка «при наличии медицинского заключения» — проверьте вручную');
}

if (modified) {
  const out = hadCRLF ? c.replace(/\n/g, '\r\n') : c;
  fs.writeFileSync(target, out, 'utf8');
  console.log(`💾 Файл сохранен: ${target}`);
} else {
  console.log('ℹ️ Изменений не потребовалось');
}
console.log('\n🏁 Готово. Проверка: npm run build → npm run preview → страница /blog/sverhurochnye-pri-smennom-grafike-2026');
