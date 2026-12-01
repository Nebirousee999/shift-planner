import fs from "fs";
import path from "path";

const filePath = path.resolve(process.cwd(), "frontend/vite.config.ts");
if (!fs.existsSync(filePath)) {
  console.error("❌ vite.config.ts не найден");
  process.exit(1);
}

let content = fs.readFileSync(filePath, "utf8");
console.log("⏳ Исправляем ошибку TS6133 (unused 'res')...");

// Меняем (req: any, res: any, next: any) на (req: any, _res: any, next: any)
content = content.replace(
  /\(req:\s*any,\s*res:\s*any,\s*next:\s*any\)/,
  "(req: any, _res: any, next: any)"
);

fs.writeFileSync(filePath, content, "utf8");
console.log("✅ Успех! Аргумент 'res' переименован в '_res'. Ошибка сборки устранена.");