// fix-ts-shiftform.mjs
// Убирает .default("day") из shiftSchema — типы useForm и zodResolver совпадают.
import fs from 'fs';

const FILE = 'frontend/src/pages/TemplatesPage.tsx';
let body = fs.readFileSync(FILE, 'utf8');
const hadCRLF = /\r\n/.test(body);
if (hadCRLF) body = body.replace(/\r\n/g, '\n');

const search = `  type: z.enum(["day", "night"]).default("day"),`;
const replacement = `  type: z.enum(["day", "night"]),`;

const idx = body.indexOf(search);
if (idx === -1) {
  console.error('✗ Якорь не найден');
  process.exit(1);
}

body = body.slice(0, idx) + replacement + body.slice(idx + search.length);

if (hadCRLF) body = body.replace(/\n/g, '\r\n');
fs.writeFileSync(FILE, body, 'utf8');
console.log('✓ .default("day") убран из shiftSchema');