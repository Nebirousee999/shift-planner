// superpatch.mjs
// Задача: Обновить панель калькулятора (убрать кнопку Excel, изменить тексты).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = "frontend/src/pages/CalculatorPage.tsx";
const fullPath = path.join(__dirname, file);

if (!fs.existsSync(fullPath)) {
  console.error(`[FATAL] файл не найден: ${file}`);
  process.exit(1);
}

let content = fs.readFileSync(fullPath, "utf8");
const original = content;
const eol = content.includes("\r\n") ? "\r\n" : "\n";
content = content.replace(/\r\n/g, "\n");

let applied = 0;

// 1. Заменяем блок кнопок (убираем "Скачать Excel", делаем кнопку "Скачать график на почту")
const oldButtons = `                <button
                  disabled={isDownloading}
                  onClick={() => { trackOnce("calc_download_excel_click"); void downloadExcel(); }}
                  className="inline-flex items-center gap-2 bg-brand-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-brand-700 shadow-sm transition-all w-full xl:w-auto justify-center"
                >
                  {isDownloading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />} Скачать Excel
                </button>
                {!isRealUser && (
                  <button
                    onClick={() => { trackOnce("calc_open_save_form_click"); setIsSaving(true); }}
                    className="text-sm font-medium text-slate-500 hover:text-brand-600 underline decoration-slate-300 underline-offset-4 transition-colors"
                  >
                    Или сохраните график в аккаунте
                  </button>
                )}`;

const newButtons = `                {!isRealUser && (
                  <button
                    onClick={() => { trackOnce("calc_open_save_form_click"); setIsSaving(true); }}
                    className="inline-flex items-center gap-2 bg-brand-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-brand-700 shadow-sm transition-all w-full xl:w-auto justify-center"
                  >
                    <Mail className="w-5 h-5" /> Скачать график на почту
                  </button>
                )}`;

if (content.includes(oldButtons)) {
  content = content.split(oldButtons).join(newButtons);
  applied++;
}

// 2. Меняем текст над формой ввода почты
const oldText = `              <p className="text-sm text-slate-700 max-w-3xl animate-fade-in font-medium">
                Напишите email, чтобы мы привязали все смены к вашей почте на сайте и прислали на почту файл эксель со сменами.
              </p>`;

const newText = `              <p className="text-sm text-slate-700 max-w-3xl animate-fade-in font-medium">
                Пришлём график в Excel на почту и сохраним его в вашем календаре на сайте.
              </p>`;

if (content.includes(oldText)) {
  content = content.split(oldText).join(newText);
  applied++;
}

// 3. Меняем текст кнопки отправки
const oldBtnText = `                  {loading ? "Сохранение..." : "Сохранить в аккаунте"}`;
const newBtnText = `                  {loading ? "Отправка..." : "Прислать график"}`;

if (content.includes(oldBtnText)) {
  content = content.split(oldBtnText).join(newBtnText);
  applied++;
}

if (content !== original.replace(/\r\n/g, "\n")) {
  fs.writeFileSync(fullPath, content.replace(/\n/g, eol), "utf8");
  console.log(`\n[SAVE] ${file} — обновлены тексты и кнопки (применено правок: ${applied})`);
} else {
  console.log(`\n[NOOP] без изменений (возможно, тексты уже обновлены)`);
}