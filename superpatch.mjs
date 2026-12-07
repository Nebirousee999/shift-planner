import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend/scripts/prerender.mjs');

const content = `// frontend/scripts/prerender.mjs
// Пререндер статических страниц (лендинг + статьи) через современный Puppeteer.
// Запускается автоматически после vite build.

import fs from "fs";
import puppeteer from "puppeteer";
import { createServer } from "http";
import { readFile, writeFile, mkdir, stat, copyFile } from "fs/promises";
import { join, extname, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");

// ─── 1. Извлекаем слаги статей из blogData.ts ───
const blogDataSrc = await readFile(join(ROOT, "src", "data", "blogData.ts"), "utf8");
const slugs = [...blogDataSrc.matchAll(/slug:\\s*["']([^"']+)["']/g)].map(m => m[1]);
const routes = ["/", "/blog", ...slugs.map(s => \`/blog/\${s}\`)];
console.log(\`
[prerender] Routes to prerender: \${routes.length}\`);

// ─── 2. Простой статический сервер для dist/ ───
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = join(DIST, pathname);

    const isDir = await stat(filePath).then(s => s.isDirectory()).catch(() => false);
    if (isDir) filePath = join(filePath, "index.html");

    const exists = await stat(filePath).then(() => true).catch(() => false);
    let content;
    if (exists) {
      content = await readFile(filePath);
    } else if (!extname(pathname)) {
      content = await readFile(join(DIST, "index.html")); // SPA-каркас для маршрутов без файла
    } else {
      res.writeHead(404); res.end("Not found"); return;
    }

    const ext = extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(content);
  } catch (e) {
    console.error("[prerender] Server error:", e);
    res.writeHead(500); res.end("Internal error");
  }
});

await new Promise((resolve, reject) => {
  server.listen(0, "127.0.0.1", () => resolve(undefined));
  server.on("error", reject);
});
const port = server.address().port;
console.log(\`[prerender] Static server: http://127.0.0.1:\${port}\`);

// Сохраняем чистую SPA-заглушку ДО перезаписи index.html лендингом.
try {
  await copyFile(join(DIST, "index.html"), join(DIST, "spa-shell.html"));
  console.log("[prerender] SPA shell saved: dist/spa-shell.html");
} catch (e) {
  console.warn("[prerender] Не удалось сохранить spa-shell.html:", e.message);
}

// ─── 3. Puppeteer ───
const getBrowserPath = () => {
  const localAppData = process.env.LOCALAPPDATA || "";
  const paths = [
    "C:\\\\Program Files\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe",
    "C:\\\\Program Files (x86)\\\\Google\\\\Chrome\\\\Application\\\\chrome.exe",
    "C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe",
    "C:\\\\Program Files\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe",
    "C:\\\\Program Files\\\\Yandex\\\\YandexBrowser\\\\Application\\\\browser.exe",
    "C:\\\\Program Files (x86)\\\\Yandex\\\\YandexBrowser\\\\Application\\\\browser.exe",
    localAppData ? localAppData + "\\\\Yandex\\\\YandexBrowser\\\\Application\\\\browser.exe" : ""
  ];
  
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
};

const execPath = getBrowserPath();
console.log("[prerender] Using browser:", execPath || "Puppeteer default");

const browser = await puppeteer.launch({ 
  ...(process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {}), 
  headless: true,
  executablePath: execPath,
  args: ['--disable-extensions', '--no-sandbox', '--disable-setuid-sandbox']
});
const page = await browser.newPage();
await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
await page.setViewport({ width: 1280, height: 800 });

// ─── Слушатели ошибок ───
page.on('pageerror', (e) => console.error(\`[prerender] pageerror:\`, e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error(\`[prerender] console.error:\`, m.text());
});

let errors = 0;

const baseHtmlTemplate = await readFile(join(DIST, "spa-shell.html"), "utf8");

function injectIntoRoot(template, html) {
  const open = template.indexOf('<div id="root">');
  if (open === -1) throw new Error('[prerender] В шаблоне нет <div id="root">');
  const at = template.indexOf('>', open) + 1;
  return template.slice(0, at) + html + template.slice(at);
}

const showRoot = (s, route, label) => {
  const i = s.indexOf('<div id="root">');
  console.log(\`[prerender] \${route} [\${label}]: len=\${s.length}, root: \${JSON.stringify(s.slice(i, i + 60))}\`);
};

for (const route of routes) {
  const url = \`http://127.0.0.1:\${port}\${route}\`;
  console.log(\`[prerender] Rendering \${route}...\`);

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    try {
      await page.waitForFunction(
        () => (document.getElementById('root')?.innerHTML.length ?? 0) > 500,
        { timeout: 20000 }
      );
    } catch {
      console.warn(\`[prerender] \${route}: контент не наполнился за 20 с\`);
    }
    await new Promise((r) => setTimeout(r, 800));

    await page.evaluate(() => {
      const title = document.title;
      const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
      const route = window.location.pathname;
      const setMeta = (property, content) => {
        let el = document.querySelector(\`meta[property="\${property}"]\`);
        if (el) el.setAttribute('content', content);
      };
      setMeta('og:title', title);
      setMeta('og:description', desc);
      setMeta('og:url', 'https://shift-planner.ru' + route);
      setMeta('twitter:title', title);
      setMeta('twitter:description', desc);
      setMeta('twitter:url', 'https://shift-planner.ru' + route);
    });

    // Убираем баннеры и чат из DOM ДО извлечения HTML
    await page.evaluate(() => {
      document.querySelectorAll('.fixed.bottom-4, .fixed.bottom-6').forEach(el => el.remove());
    });

    const rootHtml = await page.evaluate(() => {
      const root = document.getElementById('root');
      return root ? root.innerHTML : '';
    });
    
    console.log(\`[prerender] \${route}: rootHtml len=\${rootHtml.length}, head=\${JSON.stringify(rootHtml.slice(0, 80))}\`);
    if (!rootHtml) throw new Error(\`[prerender] \${route}: rootHtml пустой — React не смонтировался\`);
    if (rootHtml.length < 300) throw new Error(\`[prerender] \${route}: в root только заглушка (\${rootHtml.length} байт) — не сохраняю\`);

    let finalHtml = injectIntoRoot(baseHtmlTemplate, rootHtml);
    showRoot(finalHtml, route, "после вставки");

    // Осталась только чистка http://127.0.0.1 и метрики-phono
    finalHtml = finalHtml.replace(/http:\\/\\/127\\.0\\.0\\.1:\\d+/g, "");
    finalHtml = finalHtml.replace(/<script[^>]*src="https:\\/\\/mc\\.yandex\\.ru\\/metrika\\/tag_phono\\.js"[^>]*><\\/script>/g, "");
    
    showRoot(finalHtml, route, "после чисток");

    const ri = finalHtml.indexOf('<div id="root">');
    if (finalHtml.slice(ri, ri + 21) === '<div id="root"></div>') {
      throw new Error(\`[prerender] \${route}: root пуст после всех чисток — битый файл не сохраняю\`);
    }

    const targetDir = route === "/" ? DIST : join(DIST, route);
    await mkdir(targetDir, { recursive: true });
    await writeFile(join(targetDir, "index.html"), finalHtml, "utf8");
    console.log(\`[prerender]   ✓ saved: \${route}/index.html\`);
  } catch (e) {
    console.warn(\`[prerender]   ↺ retry \${route} (\${e.message})\`);
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
      try {
        await page.waitForFunction(
          () => (document.getElementById('root')?.innerHTML.length ?? 0) > 500,
          { timeout: 30000 }
        );
      } catch {
        console.warn(\`[prerender] \${route}: контент не наполнился за 30 с (retry)\`);
      }
      await new Promise((r) => setTimeout(r, 800));

      // Убираем баннеры и чат из DOM ДО извлечения HTML
      await page.evaluate(() => {
        document.querySelectorAll('.fixed.bottom-4, .fixed.bottom-6').forEach(el => el.remove());
      });

      const rootHtml = await page.evaluate(() => {
        const root = document.getElementById('root');
        return root ? root.innerHTML : '';
      });
      
      console.log(\`[prerender] \${route}: rootHtml len=\${rootHtml.length}, head=\${JSON.stringify(rootHtml.slice(0, 80))}\`);
      if (!rootHtml) throw new Error(\`[prerender] \${route}: rootHtml пустой на retry — React не смонтировался\`);
      if (rootHtml.length < 300) throw new Error(\`[prerender] \${route}: в root только заглушка на retry (\${rootHtml.length} байт) — не сохраняю\`);

      let finalHtml = injectIntoRoot(baseHtmlTemplate, rootHtml);
      showRoot(finalHtml, route, "после вставки (retry)");

      finalHtml = finalHtml.replace(/http:\\/\\/127\\.0\\.0\\.1:\\d+/g, "");
      finalHtml = finalHtml.replace(/<script[^>]*src="https:\\/\\/mc\\.yandex\\.ru\\/metrika\\/tag_phono\\.js"[^>]*><\\/script>/g, "");

      showRoot(finalHtml, route, "после чисток (retry)");

      const ri = finalHtml.indexOf('<div id="root">');
      if (finalHtml.slice(ri, ri + 21) === '<div id="root"></div>') {
        throw new Error(\`[prerender] \${route}: root пуст после всех чисток на retry — битый файл не сохраняю\`);
      }

      const targetDir = route === "/" ? DIST : join(DIST, route);
      await mkdir(targetDir, { recursive: true });
      await writeFile(join(targetDir, "index.html"), finalHtml, "utf8");
      console.log(\`[prerender]   ✓ saved on retry: \${route}/index.html\`);
    } catch (e2) {
      console.error(\`[prerender]   ✗ error on \${route}:\`, e2.message);
      errors++;
    }
  }
}

await browser.close();
server.close();

if (errors > 0) {
  console.warn(\`\\n[prerender] Completed with \${errors} error(s). Проверьте логи.\`);
  process.exit(1);
}

console.log("\\n[prerender] ✅ Complete. All routes saved.");
`;

fs.writeFileSync(filePath, content, 'utf8');
console.log(`💾 Файл полностью обновлен: ${filePath}`);
console.log('🎉 Все правки применены: устойчивый сервер, waitForFunction > 500 и защита от заглушек.');