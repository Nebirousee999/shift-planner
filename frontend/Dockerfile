# Этап сборки React
FROM node:22-alpine AS builder

# Chromium для prerender-скрипта (в alpine нет системного Chrome)
RUN apk add --no-cache chromium

# Обёртка: puppeteer в контейнере работает под root,
# без --no-sandbox Chromium не стартует.
RUN printf '#!/bin/sh\nexec /usr/bin/chromium-browser --no-sandbox --disable-setuid-sandbox --disable-dev-shm-usage "$@"\n' > /usr/bin/chrome \
    && chmod +x /usr/bin/chrome

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chrome

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Вшиваем URL бэкенда в React-код
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL

ARG VITE_ADMIN_EMAIL
ENV VITE_ADMIN_EMAIL=$VITE_ADMIN_EMAIL

RUN npm run build

# Этап раздачи через Nginx
FROM nginx:alpine

# Копируем кастомный конфиг Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Копируем собранные файлы
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
