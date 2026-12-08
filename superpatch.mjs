// superpatch.mjs
// Правка: Усиленное логирование ошибок и навигации в prerender.mjs.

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

patchFile("frontend/scripts/prerender.mjs", [
  // 1. Вставляем усиленные слушатели сразу после создания страницы
  [
    `const page = await browser.newPage();
await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
await page.setViewport({ width: 1280, height: 800 });`,
    `const page = await browser.newPage();

// 👇 УСИЛЕННОЕ ЛОГИРОВАНИЕ (стек ошибок + навигация)
if (!page.listeners('framenavigated').length) {
  page.on('pageerror', (e) =>
    console.error(\`[pageerror] \${e.message}\\n\${(e.stack || '').split('\\n').slice(0, 5).join('\\n')}\`)
  );
  page.on('framenavigated', (f) => console.log(\`[nav] → \${f.url()}\`));
}

await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
await page.setViewport({ width: 1280, height: 800 });`
  ]
]);

console.log("\nПравка применена успешно.");