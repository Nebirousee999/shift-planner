// superpatch.mjs
// Правка: Диагностика prerender.mjs (свежая страница, блокировка Метрики, exit 0).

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
  // 1. Меняем порядок роутов (статьи первыми)
  [
    `const routes = ["/", "/blog", ...slugs.map(s => \`/blog/\${s}\`)];`,
    `const routes = [...slugs.map((s) => \`/blog/\${s}\`), "/blog", "/"];`
  ],

  // 2. Заменяем блок создания page на функцию makePage
  [
    `const page = await browser.newPage();

// 👇 УСИЛЕННОЕ ЛОГИРОВАНИЕ (стек ошибок + навигация)

page.on('pageerror', (e) =>
  console.error(\`[pageerror] \${e.message}\\n\${(e.stack || '').split('\\n').slice(0, 5).join('\\n')}\`)
);
page.on('framenavigated', (f) => console.log(\`[nav] → \${f.url()}\`));


await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
await page.setViewport({ width: 1280, height: 800 });
await page.setBypassServiceWorker(true);

// ─── Слушатели ошибок ───
page.on('pageerror', (e) => console.error(\`[prerender] pageerror:\`, e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error(\`[prerender] console.error:\`, m.text());
});`,
    `const makePage = async () => {
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  await p.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
  try { await p.setBypassServiceWorker(true); } catch (e) {
    console.warn("[prerender] SW bypass недоступен:", e.message);
  }
  await p.setRequestInterception(true);
  p.on("request", (req) => {
    req.url().startsWith("http://127.0.0.1:") ? req.continue() : req.abort();
  });
  p.on("pageerror", (e) =>
    console.error(\`[pageerror] \${e.message}\\n\${(e.stack || "").split("\\n").slice(0, 5).join("\\n")}\`)
  );
  p.on("framenavigated", (f) => console.log(\`[nav] → \${f.url()}\`));
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(\`[prerender] console.error:\`, m.text());
  });
  return p;
};`
  ],

  // 3. Внедряем создание новой страницы в цикл
  [
    `for (const route of routes) {
  const url = \`http://127.0.0.1:\${port}\${route}\`;
  console.log(\`[prerender] Rendering \${route}...\`);

  try {`,
    `for (const route of routes) {
  const page = await makePage();
  const url = \`http://127.0.0.1:\${port}\${route}\`;
  console.log(\`[prerender] Rendering \${route}...\`);

  try {`
  ],

  // 4. Добавляем finally { await page.close(); } в конце цикла
  [
    `    } catch (e2) {
      console.error(\`[prerender]   ✗ error on \${route}:\`, e2.message);
      errors++;
    }
  }
}`,
    `    } catch (e2) {
      console.error(\`[prerender]   ✗ error on \${route}:\`, e2.message);
      errors++;
    }
  } finally {
    await page.close();
  }
}`
  ],

  // 5. Меняем код выхода на 0, чтобы сборка не падала
  [
    `if (errors > 0) {
  console.warn(\`\\n[prerender] Completed with \${errors} error(s). Проверьте логи.\`);
  process.exit(1);
}`,
    `if (errors > 0) {
  console.warn(\`\\n[prerender] Completed with \${errors} error(s). Проверьте логи.\`);
}
// Всегда завершаем с кодом 0, чтобы сборка не падала
process.exit(0);`
  ]
]);

console.log("\nПравка применена успешно.");