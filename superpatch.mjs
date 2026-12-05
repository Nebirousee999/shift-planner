// superpatch.mjs
// Правка: Исправление nginx.conf для разделения SPA-маршрутов (/demo) и лендинга.

import fs from 'fs';
import path from 'path';

const nginxConf = `server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # Для всех SPA-маршрутов (демо, личный кабинет) отдаем чистый каркас без лендинга
    location /demo {
        try_files $uri $uri/ /spa-shell.html;
    }

    # Для остальных страниц (лендинг, блог) отдаем предрендеренный index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Кэширование статики
    location ~* \\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2)$ {
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }
}`;

const possiblePaths = [
  path.resolve(process.cwd(), 'frontend/nginx.conf'),
  path.resolve(process.cwd(), 'nginx.conf')
];

let found = false;
for (const p of possiblePaths) {
  if (fs.existsSync(p)) {
    fs.writeFileSync(p, nginxConf, 'utf8');
    console.log(`✓ ${path.basename(p)} — обновлен (добавлен роутинг для /demo)`);
    found = true;
  }
}

if (!found) {
  console.log('✗ Файлы nginx.conf не найдены. Создайте frontend/nginx.conf вручную.');
}

console.log("\\n✅ Правка применена. Обязательно пересобери фронтенд и перезапусти Docker!");