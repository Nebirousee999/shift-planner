// superpatch.mjs
// Правка: Исправление ошибок TypeScript (noImplicitAny) в guestAdapter.ts.

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const normalizeLF = (s) => s.replace(/\r\n/g, "\n");

function patchFile(relPath, replacements) {
  const filePath = resolve(process.cwd(), relPath);
  if (!existsSync(filePath)) {
    console.error(`✗ Файл не найден: ${relPath}`);
    process.exit(1);
  }

  const raw = readFileSync(filePath, "utf8");
  const hadCRLF = raw.includes("\r\n");
  let content = normalizeLF(raw);
  let applied = 0;

  for (const [from, to] of replacements) {
    const fromN = normalizeLF(from);
    const toN = normalizeLF(to);
    if (!content.includes(fromN)) {
      console.error(`✗ Паттерн не найден в ${relPath}:`);
      console.error("---");
      console.error(from);
      console.error("---");
      process.exit(1);
    }
    content = content.replace(fromN, toN);
    applied++;
  }

  const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
  writeFileSync(filePath, finalContent, "utf8");
  console.log(`✓ ${relPath} — применено замен: ${applied}`);
}

patchFile("frontend/src/api/guestAdapter.ts", [
  [
    `      if (vacations.some((v) => s.userId === v.userId && d >= v.startDate && d <= v.endDate)) return false;
      if (sick.some((sl) => s.userId === sl.userId && d >= sl.startDate && d <= sl.endDate)) return false;`,
    `      if (vacations.some((v: any) => s.userId === v.userId && d >= v.startDate && d <= v.endDate)) return false;
      if (sick.some((sl: any) => s.userId === sl.userId && d >= sl.startDate && d <= sl.endDate)) return false;`
  ],
  [
    `    const safeShifts = currentWeek ? (currentWeek.shifts || []).map(enrich) : [];
    const todayShifts = safeShifts.filter((s: any) => s.shiftDate === todayStr);`,
    `    const safeShifts = currentWeek ? (currentWeek.shifts || []).map((s: any) => enrich(s)) : [];
    const todayShifts = safeShifts.filter((s: any) => s.shiftDate === todayStr);`
  ]
]);

console.log("\nПравка применена успешно.");