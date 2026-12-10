// xlsx2json.mjs — экспорт кампании из Excel в JSON для пересылки
// Запуск: node xlsx2json.mjs [файл.xlsx]   (по умолчанию Кампания1_Calc_v3.xlsx)
import ExcelJS from 'exceljs';

const FILE = process.argv[2] || 'Кампания1_Calc_v3.xlsx';
const OUT = FILE.replace(/\.xlsx$/i, '') + '.json';

const clean = (v) => {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map(t => t.text).join('').trim();
    if (v.text != null) return String(v.text).trim();
    if (v.result != null) return String(v.result).trim();
    return '';
  }
  return String(v).trim();
};

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(FILE);
const ws = wb.worksheets[0];

// ── Ищем строку шапки ──
let hdr = 0;
outer:
for (let r = 1; r <= 15; r++) {
  for (let c = 1; c <= 120; c++) {
    if (clean(ws.getRow(r).getCell(c).value).includes('Фраза (с минус')) { hdr = r; break outer; }
  }
}
if (!hdr) { console.error('Шапка не найдена — это тот ли файл?'); process.exit(1); }

// ── Карта колонок: имена из шапки + из подшапки (зона Комбинаторики подписана в подшапке) ──
const colTop = {}, colSub = {};
for (let c = 1; c <= 120; c++) {
  const h1 = clean(ws.getRow(hdr).getCell(c).value);
  const h2 = clean(ws.getRow(hdr + 1).getCell(c).value);
  if (h1 && colTop[h1] === undefined) colTop[h1] = c;
  if (h2) colSub[h2] = c;
}
const col = { ...colTop };
// Зона Комбинаторики: capitalized имена побеждают (Заголовок 1..7, Текст 1..3)
for (const k of ['Заголовок 1','Заголовок 2','Заголовок 3','Текст 1','Текст 2','Текст 3'])
  if (colSub[k] !== undefined) col[k] = colSub[k];

const C = {
  type: col['Тип объявления'],
  group: col['Название группы'],
  gnum: col['Номер группы'],
  phrase: col['Фраза (с минус-словами)'],
  url: col['Ссылка'],
  quickH: col['Заголовки быстрых ссылок'],
  quickD: col['Описания быстрых ссылок'],
  quickU: col['Адреса быстрых ссылок'],
  utoch: col['Уточнения'],
  minusG: col['Минус-фразы на группу'],
  age: col['Возрастные ограничения'],
  param1: col['Параметр 1'],
  param2: col['Параметр 2'],
  region: col['Регион'],
};

// ── Минус-фразы кампании (над шапкой) ──
let campaignMinus = '';
for (let r = 1; r < hdr; r++) {
  for (let c = 1; c <= 20; c++) {
    if (clean(ws.getRow(r).getCell(c).value) === 'Минус-фразы на кампанию:') {
      campaignMinus = clean(ws.getRow(r).getCell(c + 1).value);
    }
  }
}

// ── Группируем строки ──
const groups = new Map();
for (let r = hdr + 2; r <= ws.rowCount; r++) {
  const row = ws.getRow(r);
  const phrase = clean(row.getCell(C.phrase).value);
  const gname = clean(row.getCell(C.group).value);
  if (!phrase || !gname) continue;

  const gnum = clean(row.getCell(C.gnum).value) || gname;
  const key = gnum + '|' + gname;
  if (!groups.has(key)) {
    groups.set(key, {
      num: Number(gnum) || null,
      name: gname,
      type: clean(row.getCell(C.type).value) || 'Комбинаторное',
      headlines: [1,2,3].map(n => clean(row.getCell(col[`Заголовок ${n}`]).value)).filter(Boolean),
      texts: [1,2,3].map(n => clean(row.getCell(col[`Текст ${n}`]).value)).filter(Boolean),
      url: clean(row.getCell(C.url).value),
      quickLinks: clean(row.getCell(C.quickH).value).split('||').filter(Boolean),
      quickDescs: clean(row.getCell(C.quickD).value).split('||').filter(Boolean),
      quickUrls: clean(row.getCell(C.quickU).value).split('||').filter(Boolean),
      utoch: clean(row.getCell(C.utoch).value).split('||').filter(Boolean),
      minus: clean(row.getCell(C.minusG).value),
      age: clean(row.getCell(C.age).value) || null,
      param1: clean(row.getCell(C.param1).value) || null,
      param2: clean(row.getCell(C.param2).value) || null,
      phrases: [],
    });
  }
  groups.get(key).phrases.push(phrase);
}

const out = {
  file: FILE,
  campaignMinus,
  groups: [...groups.values()],
};
await (await import('fs/promises')).writeFile(OUT, JSON.stringify(out, null, 1), 'utf8');

const totalPhrases = out.groups.reduce((s, g) => s + g.phrases.length, 0);
console.log(`Готово: ${OUT}`);
console.log(`Групп: ${out.groups.length}, фраз: ${totalPhrases}`);
console.log(`Размер JSON: ${(await import('fs/promises')).then ? '' : ''}${(await import('fs/promises')).stat ? '' : ''}`);
import { statSync } from 'fs';
console.log(`Размер JSON: ${(statSync(OUT).size / 1024).toFixed(1)} КБ`);
