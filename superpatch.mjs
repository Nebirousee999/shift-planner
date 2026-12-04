import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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

// 1. Dockerfile: Chromium + обёртка с --no-sandbox + env для puppeteer
patch('Dockerfile', [
  {
    from: 'FROM node:22-alpine AS builder\n\nWORKDIR /app',
    to: [
      'FROM node:22-alpine AS builder',
      '',
      '# Chromium для prerender-скрипта (в alpine нет системного Chrome)',
      'RUN apk add --no-cache chromium',
      '',
      '# Обёртка: puppeteer в контейнере работает под root,',
      '# без --no-sandbox Chromium не стартует.',
      'RUN printf \'#!/bin/sh\\nexec /usr/bin/chromium-browser --no-sandbox --disable-setuid-sandbox --disable-dev-shm-usage "$@"\\n\' > /usr/bin/chrome \\',
      '    && chmod +x /usr/bin/chrome',
      '',
      'ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chrome',
      '',
      'WORKDIR /app',
    ].join('\n'),
    description: 'Установка Chromium и обёртки с --no-sandbox',
  },
], 'Dockerfile');

// 2. prerender.mjs: поддержка PUPPETEER_EXECUTABLE_PATH.
//    Инжектим executablePath в каждый вызов puppeteer.launch(
//    через spread — не ломаем существующие опции.
//    Если env не задан (локальный запуск на Windows) — поведение не меняется.
patch(path.join('scripts', 'prerender.mjs'), [
  {
    from: 'puppeteer.launch(',
    to: 'puppeteer.launch({ ...(process.env.PUPPETEER_EXECUTABLE_PATH ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH } : {}), ',
    description: 'prerender: executablePath из env (PUPPETEER_EXECUTABLE_PATH)',
  },
], 'prerender.mjs');

console.log('');
console.log('✅ Готово. Дальше:');
console.log('   git add frontend/Dockerfile frontend/scripts/prerender.mjs frontend/public');
console.log('   git commit -m "Chromium в Dockerfile + prerender через PUPPETEER_EXECUTABLE_PATH"');
console.log('   git push origin main');
console.log('   И на сервере: bash deploy.sh');
