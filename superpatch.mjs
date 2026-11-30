import fs from "fs";
import path from "path";

const filePath = path.resolve(process.cwd(), "frontend/vite.config.ts");
if (!fs.existsSync(filePath)) {
  console.error(`✗ Файл не найден: ${filePath}`);
  process.exit(1);
}

console.log("⏳ Добавляем serveStaticSeoPages() в массив plugins...");

let content = fs.readFileSync(filePath, "utf8");

// Проверяем, добавлен ли уже вызов плагина в массив (а не просто объявлен)
if (!content.includes("serveStaticSeoPages(),") && !content.includes("serveStaticSeoPages()\n")) {
  // Ищем "plugins: [" и "react()," и вставляем наш плагин сразу после react()
  content = content.replace(
    /(plugins:\s*\[\s*react\(\),?)/,
    `$1\n    serveStaticSeoPages(),`
  );
  
  fs.writeFileSync(filePath, content, "utf8");
  console.log("✅ Успех! Плагин добавлен в массив plugins.");
  console.log("Теперь блок plugins выглядит так:");
  console.log(`
  plugins: [
    react(),
    serveStaticSeoPages(),
    tailwindcss(),
    // ...
  ]
  `);
} else {
  console.log("⚠️ Плагин уже добавлен в массив plugins. Пропускаем.");
}

console.log("👉 Обязательно перезапустите сервер (Ctrl+C -> npm run dev).");