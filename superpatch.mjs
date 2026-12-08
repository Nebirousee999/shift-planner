// superpatch.mjs
// Правка: Визуальное выделение смены с отгулом (точечная замена классов).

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

patchFile("frontend/src/pages/WeekDetailPage.tsx", [
  // 1. Усиливаем рамку смены (меняем только имя класса)
  [
    'ring-2 ring-amber-400/70',
    'ring-2 ring-amber-500 shadow-md'
  ],
  // 2. Делаем внутреннюю плашку отгула более заметной
  [
    'className="mt-2 p-2 bg-white rounded border border-amber-300 shadow-sm animate-fade-in"',
    'className="mt-2 p-2 bg-amber-50 rounded border border-amber-300 shadow-md animate-fade-in"'
  ]
]);

console.log("\nПравка применена успешно.");