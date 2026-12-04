import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FE = path.join(__dirname, 'frontend');

function patch(file, replacements, label) {
  const p = path.join(FE, file);
  if (!fs.existsSync(p)) {
    console.error(`❌ [${label}] Не найден файл: ${p}`);
    return;
  }
  let content = fs.readFileSync(p, 'utf8');
  let changed = 0;
  for (const { from, to, description } of replacements) {
    if (content.includes(to) && !content.includes(from)) {
      console.log(`ℹ️  [${label}] Уже пропатчено: ${description}`);
      continue;
    }
    if (!content.includes(from)) {
      console.warn(`⚠️  [${label}] Фрагмент не найден: ${description}`);
      continue;
    }
    content = content.split(from).join(to);
    changed++;
    console.log(`✅ [${label}] ${description}`);
  }
  if (changed > 0) {
    fs.copyFileSync(p, p + '.bak');
    fs.writeFileSync(p, content, 'utf8');
    console.log(`💾 Обновлён: ${p}`);
  } else {
    console.log(`ℹ️  [${label}] Изменения не требуются.`);
  }
}

// 1. prerender.mjs: копируем чистую SPA-заглушку ДО того, как затрём index.html лендингом
patch(path.join('scripts', 'prerender.mjs'), [
  {
    from: 'import { readFile, writeFile, mkdir, stat } from "fs/promises";',
    to: 'import { readFile, writeFile, mkdir, stat, copyFile } from "fs/promises";',
    description: 'Импорт copyFile',
  },
  {
    from: 'console.log(`[prerender] Static server: http://127.0.0.1:${port}`);',
    to: [
      'console.log(`[prerender] Static server: http://127.0.0.1:${port}`);',
      '',
      '// Сохраняем чистую SPA-заглушку ДО перезаписи index.html лендингом.',
      '// Она станет fallback\'ом nginx для всех SPA-маршрутов (/demo/*, /app/* и т.д.)',
      'try {',
      '  await copyFile(join(DIST, "index.html"), join(DIST, "spa-shell.html"));',
      '  console.log("[prerender] SPA shell saved: dist/spa-shell.html");',
      '} catch (e) {',
      '  console.warn("[prerender] Не удалось сохранить spa-shell.html:", e.message);',
      '}',
    ].join('\n'),
    description: 'Сохранение SPA-заглушки перед рендером',
  },
], 'prerender.mjs');

// 2. nginx.conf: fallback для SPA-маршрутов → /spa-shell.html вместо /index.html
const nginxPath = path.join(FE, 'nginx.conf');
if (!fs.existsSync(nginxPath)) {
  console.error('❌ Не найден frontend/nginx.conf — пришлите его содержимое мне.');
} else {
  let c = fs.readFileSync(nginxPath, 'utf8');
  const patched = c.replace(/try_files([^;]*)\s+\/index\.html\s*;/g, 'try_files$1 /spa-shell.html;');
  if (patched !== c) {
    fs.copyFileSync(nginxPath, nginxPath + '.bak');
    fs.writeFileSync(nginxPath, patched, 'utf8');
    console.log('✅ [nginx.conf] try_files fallback изменён на /spa-shell.html');
    console.log('💾 Обновлён: ' + nginxPath);
  } else {
    console.warn('⚠️ [nginx.conf] try_files с /index.html не найден — пришлите содержимое файла:');
    console.log('─────────── nginx.conf ───────────');
    console.log(c);
  }
}
