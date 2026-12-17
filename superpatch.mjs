// superpatch-night-darken.mjs
// Затемнение только для ночных смен (более половины 22:00–06:00), вечерние 16-00 — без затемнения.
import fs from 'fs';

const FILE = 'frontend/src/pages/WeeksPage.tsx';
let body = fs.readFileSync(FILE, 'utf8');
const hadCRLF = /\r\n/.test(body);
if (hadCRLF) body = body.replace(/\r\n/g, '\n');

let errors = 0;

// 1. Добавить функцию isNightShiftByTime после isWrappingShift
const anchor = `const isWrappingShift = (s: any): boolean => {
  const [sh, sm] = String(s?.startTime || "00:00").split(":").map(Number);
  const [eh, em] = String(s?.endTime || "00:00").split(":").map(Number);
  return (eh * 60 + em) <= (sh * 60 + sm);
};`;

if (!body.includes('function isNightShiftByTime')) {
  if (!body.includes(anchor)) {
    console.error('✗ Не найден якорь isWrappingShift');
    process.exit(1);
  }
  const newFunc = `${anchor}

// Ночная смена: более половины времени приходится на 22:00–06:00.
function isNightShiftByTime(start: string, end: string): boolean {
  const toMin = (t: string) => {
    const [h, m] = String(t || "00:00").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  let s = toMin(start);
  let e = toMin(end);
  if (e <= s) e += 1440;
  const total = e - s;
  if (total <= 0) return false;
  let night = 0;
  for (let t = s; t < e; t++) {
    const hour = Math.floor((t % 1440) / 60);
    if (hour >= 22 || hour < 6) night++;
  }
  return night * 2 > total;
}`;
  body = body.replace(anchor, newFunc);
  console.log('✓ добавлена функция isNightShiftByTime');
} else {
  console.log('⏭ isNightShiftByTime уже есть');
}

// 2. В parsedShifts заменить определение isNight
const oldBlock = `    const wraps = rawEnd <= rawStart;
    const isCont = !!s.isContinuation;
    const isNight = wraps || isCont;`;

const newBlock = `    const wraps = rawEnd <= rawStart;
    const isCont = !!s.isContinuation;
    const isNight = isCont || isNightShiftByTime(s.startTime, s.endTime);`;

if (body.includes(oldBlock)) {
  body = body.replace(oldBlock, newBlock);
  console.log('✓ isNight теперь считается по 22:00–06:00 (плюс continuation)');
} else {
  console.error('✗ Не найден блок определения isNight в parsedShifts');
  errors++;
}

if (hadCRLF) body = body.replace(/\n/g, '\r\n');
fs.writeFileSync(FILE, body, 'utf8');

if (errors) {
  console.error(`\n❌ Завершено с ${errors} ошибками`);
  process.exit(1);
} else {
  console.log('\n✅ Готово. Пересобери фронт и обнови страницу.');
}