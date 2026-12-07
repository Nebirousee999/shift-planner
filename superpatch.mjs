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

    # SPA-маршруты (демо) отдают чистый каркас без лендинга
    location /demo {
        try_files $uri $uri/ /spa-shell.html;
    }

    # Для остальных страниц:
    # - если есть файл/папка (/, /blog, /grafik-2-2/) — отдаем предрендеренный index.html
    # - если нет (/calc, /login, /dashboard) — падаем в spa-shell.html для React
    location / {
        try_files $uri $uri/ /spa-shell.html;
        # Запрещаем браузеру кэшировать HTML, чтобы обновления подхватывались сразу
        add_header Cache-Control "no-cache";
    }

    # JS/CSS с хэшами в имени — кэшируем навсегда
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Кэширование статики (картинки, шрифты и т.д.)
    location ~* \\.(js|css|png|jpg|jpeg|gif|svg|ico|woff|woff2)$ {
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }
}
`;

fs.writeFileSync(filePath, content, 'utf8');
console.log(`💾 Файл полностью обновлен: ${filePath}`);
console.log('🎉 Nginx настроен: spa-shell для SPA-маршрутов и кэширование без застревания.');