// superpatch.mjs
// Правка: Удаление onClick у ссылок на SEO-страницы (графики) в лендинге.

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const filePath = resolve(process.cwd(), "frontend/src/pages/LandingPage.tsx");
if (!existsSync(filePath)) {
  console.error(`✗ Файл не найден: ${filePath}`);
  process.exit(1);
}

let content = readFileSync(filePath, "utf8");

// Регулярка находит <a href="/grafik-..." onClick={...}>
// и заменяет на чистый <a href="/grafik-...">
const regex = /<a\s+href="(\/grafik-[^"]+)"\s+onClick=\{\(e\)\s*=>\s*\{\s*e\.preventDefault\(\);\s*window\.location\.href\s*=\s*"[^"]+";\s*\}\}/g;
const matches = content.match(regex);

if (matches && matches.length > 0) {
  content = content.replace(regex, `<a href="$1"`);
  writeFileSync(filePath, content, "utf8");
  console.log(`✓ LandingPage.tsx — удален onClick у ${matches.length} ссылок.`);
} else {
  console.log("ℹ LandingPage.tsx — ссылки уже исправлены или не найдены.");
}