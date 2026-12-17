// superpatch-night-22-06.mjs
// Ночная смена в демо: 22:00–06:00 + type day/night в шаблонах и TemplatesPage.
import fs from 'fs';

let errors = 0;
const ok = (m) => console.log('✓ ' + m);
const fail = (m) => { console.error('✗ ' + m); errors++; };

function readNorm(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const hadCRLF = /\r\n/.test(raw);
  return { body: hadCRLF ? raw.replace(/\r\n/g, '\n') : raw, hadCRLF };
}
function writeNorm(file, body, hadCRLF) {
  fs.writeFileSync(file, hadCRLF ? body.replace(/\n/g, '\r\n') : body, 'utf8');
}

function rep(file, label, search, replacement, skipMarker) {
  if (!fs.existsSync(file)) { fail(`${file}: не найден`); return; }
  const { body, hadCRLF } = readNorm(file);
  if (skipMarker && body.includes(skipMarker)) { console.log(`⏭ ${file} — ${label} (уже есть)`); return; }
  const idx = body.indexOf(search);
  if (idx === -1) { fail(`${file} — ${label}: якорь не найден`); return; }
  writeNorm(file, body.slice(0, idx) + replacement + body.slice(idx + search.length), hadCRLF);
  ok(`${file} — ${label}`);
}

function repRegex(file, label, regex, replacement, skipMarker) {
  if (!fs.existsSync(file)) { fail(`${file}: не найден`); return; }
  const { body, hadCRLF } = readNorm(file);
  if (skipMarker && body.includes(skipMarker)) { console.log(`⏭ ${file} — ${label} (уже есть)`); return; }
  if (!regex.test(body)) { fail(`${file} — ${label}: regex не найден`); return; }
  const next = body.replace(regex, replacement);
  writeNorm(file, next, hadCRLF);
  ok(`${file} — ${label}`);
}

// ── 1. guestSeed.ts: типы и ночной шаблон 22–06 ──────────
rep(
  'frontend/src/lib/guestSeed.ts',
  'GuestTemplate: добавить type',
  `export type GuestTemplate = { id: string; name: string; startTime: string; endTime: string; color: string };`,
  `export type GuestTemplate = { id: string; name: string; startTime: string; endTime: string; color: string; type: "day" | "night" | null };`,
  `type: "day" | "night" | null`
);

repRegex(
  'frontend/src/lib/guestSeed.ts',
  'TEMPLATES: ночная 22-06 + type',
  /const TEMPLATES: GuestTemplate\[\] = \[[\s\S]*?\];/,
  `const TEMPLATES: GuestTemplate[] = [
  { id: "gt1", name: "Утренняя (08-16)", startTime: "08:00", endTime: "16:00", color: "#f59e0b", type: "day" },
  { id: "gt2", name: "Вечерняя (16-00)", startTime: "16:00", endTime: "00:00", color: "#8b5cf6", type: "day" },
  { id: "gt3", name: "Ночная (22-06)", startTime: "22:00", endTime: "06:00", color: "#1e293b", type: "night" },
  { id: "gt4", name: "Дневная (10-22)", startTime: "10:00", endTime: "22:00", color: "#3b82f6", type: "day" },
];`,
  `name: "Ночная (22-06)"`
);

// ── 2. guestAdapter.ts: версия демо-базы 19 ──────────────
repRegex(
  'frontend/src/api/guestAdapter.ts',
  'guest_db_version: get !== 19',
  /localStorage\.getItem\("guest_db_version"\) !== "\d+"/,
  `localStorage.getItem("guest_db_version") !== "19"`,
  `"guest_db_version") !== "19"`
);
repRegex(
  'frontend/src/api/guestAdapter.ts',
  'guest_db_version: set 19',
  /localStorage\.setItem\("guest_db_version", "\d+"\)/,
  `localStorage.setItem("guest_db_version", "19")`,
  `setItem("guest_db_version", "19")`
);

// ── 3. TemplatesPage.tsx: тип смены в форме и на карточке ──
rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'импорт Moon',
  `  Copy, Pencil, Save, ClipboardPaste, ClipboardX, Check
} from "lucide-react";`,
  `  Copy, Pencil, Save, ClipboardPaste, ClipboardX, Check, Moon
} from "lucide-react";`,
  `Check, Moon`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'shiftSchema: добавить type',
  `const shiftSchema = z.object({
  name: z.string().min(2).max(100),
  startTime: z.string().regex(timeRegex),
  endTime: z.string().regex(timeRegex),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});`,
  `const shiftSchema = z.object({
  name: z.string().min(2).max(100),
  startTime: z.string().regex(timeRegex),
  endTime: z.string().regex(timeRegex),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  type: z.enum(["day", "night"]).default("day"),
});`,
  `type: z.enum(["day", "night"]).default("day")`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'useForm defaultValues: type day',
  `  const shiftForm = useForm<ShiftForm>({
    resolver: zodResolver(shiftSchema),
    defaultValues: { name: "", startTime: "09:00", endTime: "18:00", color: "#3B82F6" },
  });`,
  `  const shiftForm = useForm<ShiftForm>({
    resolver: zodResolver(shiftSchema),
    defaultValues: { name: "", startTime: "09:00", endTime: "18:00", color: "#3B82F6", type: "day" },
  });`,
  `color: "#3B82F6", type: "day" }`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'reset при открытии нового шаблона: type day',
  `shiftForm.reset({ name: "", startTime: "09:00", endTime: "18:00", color: "#3B82F6" });`,
  `shiftForm.reset({ name: "", startTime: "09:00", endTime: "18:00", color: "#3B82F6", type: "day" });`,
  `color: "#3B82F6", type: "day" });`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'UI формы: select типа смены',
  `                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <input {...shiftForm.register("name")} placeholder="Название" />
                    <input type="time" {...shiftForm.register("startTime")} />
                    <input type="time" {...shiftForm.register("endTime")} />
                  </div>
                  <div className="flex flex-wrap gap-2">`,
  `                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <input {...shiftForm.register("name")} placeholder="Название" />
                    <input type="time" {...shiftForm.register("startTime")} />
                    <input type="time" {...shiftForm.register("endTime")} />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-medium text-slate-600">Тип смены</label>
                    <select {...shiftForm.register("type")} className="!w-auto !text-sm">
                      <option value="day">Дневная</option>
                      <option value="night">Ночная</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">`,
  `Тип смены`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'карточка: бейдж Дневная/Ночная',
  `                        <div className="flex items-center gap-2 mt-1 text-sm">
                          <span className="bg-slate-100 px-2 py-0.5 rounded">{t.startTime}</span>
                          <span>→</span>
                          <span className="bg-slate-100 px-2 py-0.5 rounded">{t.endTime}</span>
                        </div>`,
  `                        <div className="flex items-center gap-2 mt-1 text-sm">
                          <span className="bg-slate-100 px-2 py-0.5 rounded">{t.startTime}</span>
                          <span>→</span>
                          <span className="bg-slate-100 px-2 py-0.5 rounded">{t.endTime}</span>
                        </div>
                        <div className="mt-1">
                          {((t as any).type === "night") ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 font-semibold">
                              <Moon className="w-3 h-3" /> Ночная
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200 font-medium">
                              Дневная
                            </span>
                          )}
                        </div>`,
  `(t as any).type === "night"`
);

rep(
  'frontend/src/pages/TemplatesPage.tsx',
  'редактирование: подставить type',
  `shiftForm.reset({ name: t.name, startTime: t.startTime, endTime: t.endTime, color: t.color });`,
  `shiftForm.reset({ name: t.name, startTime: t.startTime, endTime: t.endTime, color: t.color, type: ((t as any).type ?? "day") as "day" | "night" });`,
  `type: ((t as any).type ?? "day")`
);

// ── 4. seed-demo.ts: type + ночной шаблон 22–06 ───────────
rep(
  'seed-demo.ts',
  'templatesData: добавить type и ночную 22-06',
  `  const templatesData = [
    { name: "Утренняя", startTime: "08:00", endTime: "16:00", color: "#3b82f6" },
    { name: "Дневная", startTime: "12:00", endTime: "20:00", color: "#10b981" },
    { name: "Вечерняя", startTime: "16:00", endTime: "00:00", color: "#f59e0b" },
  ];`,
  `  const templatesData = [
    { name: "Утренняя", startTime: "08:00", endTime: "16:00", color: "#3b82f6", type: "day" },
    { name: "Дневная", startTime: "12:00", endTime: "20:00", color: "#10b981", type: "day" },
    { name: "Вечерняя", startTime: "16:00", endTime: "00:00", color: "#f59e0b", type: "day" },
    { name: "Ночная", startTime: "22:00", endTime: "06:00", color: "#1e293b", type: "night" },
  ];`,
  `name: "Ночная", startTime: "22:00"`
);

rep(
  'seed-demo.ts',
  'insert shiftTemplates: сохранить type',
  `    const [inserted] = await db.insert(shiftTemplates).values({
      orgId: org.id,
      name: tpl.name,
      startTime: tpl.startTime,
      endTime: tpl.endTime,
      color: tpl.color,
    }).returning();`,
  `    const [inserted] = await db.insert(shiftTemplates).values({
      orgId: org.id,
      name: tpl.name,
      startTime: tpl.startTime,
      endTime: tpl.endTime,
      color: tpl.color,
      type: tpl.type,
    }).returning();`,
  `type: tpl.type,`
);

if (errors) {
  console.error(`\n❌ Завершено с ${errors} ошибками. Проверь якоря.`);
  process.exit(1);
} else {
  console.log('\n✅ Готово. Обнови страницу в демо-режиме — база пересоберётся с ночной 22:00–06:00.');
}