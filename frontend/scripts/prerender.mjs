// frontend/scripts/prerender.mjs
import fs from "fs";
import puppeteer from "puppeteer";
import { createServer } from "http";
import { readFile, writeFile, mkdir, stat, copyFile } from "fs/promises";
import { join, extname, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");

const blogDataSrc = await readFile(join(ROOT, "src", "data", "blogData.ts"), "utf8");
const slugs = [...blogDataSrc.matchAll(/slug:\s*["']([^"']+)["']/g)].map(m => m[1]);
const routes = ["/", "/blog", ...slugs.map((s) => `/blog/${s}`)];
console.log(`\n[prerender] Routes to prerender: ${routes.length}`);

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
    const ext = extname(pathname).toLowerCase();

    // Ассеты (js, css, svg, шрифты) — отдаём как есть
    if (ext) {
      const filePath = join(DIST, pathname);
      try {
        const s = await stat(filePath);
        if (s.isFile()) {
          const content = await readFile(filePath);
          res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
          res.end(content);
          return;
        }
      } catch {}
      res.writeHead(404); res.end("Not found"); return;
    }

    // Все SPA-маршруты (без расширения) — отдаём чистый SPA-каркас
    const shell = await readFile(join(DIST, "spa-shell.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(shell);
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
console.log(`[prerender] Static server: http://127.0.0.1:${port}`);

try {
  await copyFile(join(DIST, "index.html"), join(DIST, "spa-shell.html"));
  console.log("[prerender] SPA shell saved: dist/spa-shell.html");
} catch (e) {
  console.warn("[prerender] Не удалось сохранить spa-shell.html:", e.message);
}

const getBrowserPath = () => {
  const localAppData = process.env.LOCALAPPDATA || "";
  const paths = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Yandex\\YandexBrowser\\Application\\browser.exe",
    "C:\\Program Files (x86)\\Yandex\\YandexBrowser\\Application\\browser.exe",
    localAppData ? localAppData + "\\Yandex\\YandexBrowser\\Application\\browser.exe" : ""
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

const baseHtmlTemplate = await readFile(join(DIST, "spa-shell.html"), "utf8");

function injectIntoRoot(template, html) {
  const open = template.indexOf('<div id="root">');
  if (open === -1) throw new Error('[prerender] В шаблоне нет <div id="root">');
  const at = template.indexOf('>', open) + 1;
  return template.slice(0, at) + html + template.slice(at);
}

let errors = 0;

for (const route of routes) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setExtraHTTPHeaders({ "Accept-Language": "ru-RU,ru;q=0.9" });
  try { await page.setBypassServiceWorker(true); } catch (e) {}
  
  await page.setRequestInterception(true);
  const BLOCK = [/mc\.yandex\.ru/, /google-analytics/, /googletagmanager/, /sw\.js$/, /registerSW\.js$/];
  page.on("request", (req) => {
    if (BLOCK.some(re => re.test(req.url()))) return req.abort();
    req.continue();
  });

  const url = `http://127.0.0.1:${port}${route}`;
  console.log(`[prerender] Rendering ${route}...`);

  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(
      () => (document.getElementById('root')?.innerHTML.length ?? 0) > 500,
      { timeout: 20000 }
    ).catch(() => console.warn(`[prerender] ${route}: контент не наполнился за 20 с`));
    
    await new Promise((r) => setTimeout(r, 800));

    await page.evaluate(() => {
      const title = document.title;
      const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
      const route = window.location.pathname;
      const setMeta = (property, content) => {
        let el = document.querySelector(`meta[property="${property}"]`);
        if (el) el.setAttribute('content', content);
      };
      setMeta('og:title', title);
      setMeta('og:description', desc);
      setMeta('og:url', 'https://shift-planner.ru' + route);
      setMeta('twitter:title', title);
      setMeta('twitter:description', desc);
      setMeta('twitter:url', 'https://shift-planner.ru' + route);
    });

    await page.evaluate(() => {
      document.querySelectorAll('.fixed.bottom-4, .fixed.bottom-6').forEach(el => el.remove());
    });

    const rootHtml = await page.evaluate(() => {
      const root = document.getElementById('root');
      return root ? root.innerHTML : '';
    });

    if (!rootHtml) throw new Error(`rootHtml пустой`);
    if (rootHtml.length < 300) throw new Error(`root только заглушка (${rootHtml.length} байт)`);

    let finalHtml = injectIntoRoot(baseHtmlTemplate, rootHtml);
    finalHtml = finalHtml.replace(/http:\/\/127\.0\.0\.1:\d+/g, "");
    finalHtml = finalHtml.replace(/<script[^>]*src="https:\/\/mc\.yandex\.ru\/metrika\/tag_phono\.js"[^>]*><\/script>/g, "");

    const targetDir = route === "/" ? DIST : join(DIST, route);
    await mkdir(targetDir, { recursive: true });
    await writeFile(join(targetDir, "index.html"), finalHtml, "utf8");
    console.log(`[prerender]   ✓ saved: ${route}/index.html`);
  } catch (e) {
    console.error(`[prerender]   ✗ error on ${route}:`, e.message);
    errors++;
  } finally {
    await page.close();
  }
}

await browser.close();
server.close();

if (errors > 0) {
  console.warn(`\n[prerender] Completed with ${errors} error(s).`);
} else {
  console.log("\n[prerender] ✅ Complete. All routes saved.");
}