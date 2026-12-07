import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'frontend/nginx.conf');

const content = `server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # SPA-маршруты — чистый каркас без лендинга
    location /demo {
        try_files $uri $uri/ /spa-shell.html;
        add_header Cache-Control "no-cache";
    }

    # Файлы/папки есть (/, /blog, /blog/...) — пререндеренный HTML.
    # Нет (/calc, /login, ...) — фолбэк на каркас.
    location / {
        try_files $uri $uri/ /spa-shell.html;
        add_header Cache-Control "no-cache";
    }

    # Ассеты с хэшем в имени — кэш на год; ^~ обходит регексп ниже
    location ^~ /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Сервис-воркер и его загрузчик — никогда не кэшируем,
    # иначе обновления приложения будут застревать у посетителей
    location = /sw.js {
        add_header Cache-Control "no-cache";
    }
    location = /registerSW.js {
        add_header Cache-Control "no-cache";
    }

    # Прочая статика без хэшей — мягкий кэш
    location ~* \\.(png|jpg|jpeg|gif|svg|ico|woff|woff2)$ {
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }
}
`;

fs.writeFileSync(filePath, content, 'utf8');
console.log(`💾 Файл полностью обновлен: ${filePath}`);
console.log('🎉 Nginx настроен с учетом ^~ для ассетов и no-cache для Service Worker!');