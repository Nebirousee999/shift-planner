// fix-ts-data-null.mjs
// Убирает TS18047: 'data' is possibly 'null' в shiftsForSelectedDate.
import fs from 'fs';

const FILE = 'frontend/src/pages/DashboardPage.tsx';
let body = fs.readFileSync(FILE, 'utf8');
const hadCRLF = /\r\n/.test(body);
if (hadCRLF) body = body.replace(/\r\n/g, '\n');

const search = `  const shiftsForSelectedDate = useMemo(() => {
    const all = data?.currentWeek?.shifts ?? [];
    const normal = all`;

const replacement = `  const shiftsForSelectedDate = useMemo(() => {
    if (!data) return [];
    const all = data.currentWeek?.shifts ?? [];
    const normal = all`;

const idx = body.indexOf(search);
if (idx === -1) {
  console.error('✗ Якорь не найден');
  process.exit(1);
}

body = body.slice(0, idx) + replacement + body.slice(idx + search.length);

if (hadCRLF) body = body.replace(/\n/g, '\r\n');
fs.writeFileSync(FILE, body, 'utf8');
console.log('✓ guard `if (!data) return [];` добавлен в shiftsForSelectedDate');