// superpatch.mjs
// Правка: Уменьшение высоты поля и кнопки в модалке, возврат иконки влево.

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const normalizeLF = (s) => s.replace(/\r\n/g, "\n");

function patchFile(relPath, replacements) {
  const filePath = resolve(process.cwd(), relPath);
  if (!existsSync(filePath)) {
    console.error(`✗ Файл не найден: ${relPath}`);
    process.exit(1);
  }

  const raw = readFileSync(filePath, "utf8");
  const hadCRLF = raw.includes("\r\n");
  let content = normalizeLF(raw);
  let applied = 0;

  for (const [from, to] of replacements) {
    const fromN = normalizeLF(from);
    const toN = normalizeLF(to);
    if (!content.includes(fromN)) {
      console.error(`✗ Паттерн не найден в ${relPath}:`);
      console.error("---");
      console.error(from);
      console.error("---");
      process.exit(1);
    }
    content = content.replace(fromN, toN);
    applied++;
  }

  const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
  writeFileSync(filePath, finalContent, "utf8");
  console.log(`✓ ${relPath} — применено замен: ${applied}`);
}

patchFile("frontend/src/pages/CalculatorPage.tsx", [
  [
    `            <div className="flex flex-col sm:flex-row gap-2 w-full mb-4 animate-fade-in items-stretch">
              <input 
                type="email" 
                value={modalEmail} 
                onChange={(e) => setModalEmail(e.target.value)} 
                placeholder="Ваш email" 
                className="!py-3 !px-4 !w-full !text-sm flex-[2]" 
              />
              <button 
                onClick={async () => {
                  trackOnce("calc_modal_save_click");
                  const ok = await performSave(modalEmail);
                  if (ok) setShowSaveModal(false);
                }}
                disabled={loading || !modalEmail} 
                className="bg-emerald-600 text-white px-3 py-2 rounded-xl font-bold hover:bg-emerald-700 shadow-sm transition-all flex flex-col items-center justify-center gap-1 disabled:opacity-50 text-center leading-tight flex-1"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin mb-1" /> : <Mail className="w-5 h-5 mb-1" />}
                <span className="text-xs">{loading ? "Сохранение..." : "Сохранить в аккаунте"}</span>
              </button>
            </div>`,
    `            <div className="flex flex-col sm:flex-row gap-2 w-full mb-4 animate-fade-in items-stretch">
              <input 
                type="email" 
                value={modalEmail} 
                onChange={(e) => setModalEmail(e.target.value)} 
                placeholder="Ваш email" 
                className="!py-1.5 !px-3 !w-full !text-sm flex-[2] border border-slate-200 rounded-xl outline-none focus:border-emerald-500" 
              />
              <button 
                onClick={async () => {
                  trackOnce("calc_modal_save_click");
                  const ok = await performSave(modalEmail);
                  if (ok) setShowSaveModal(false);
                }}
                disabled={loading || !modalEmail} 
                className="bg-emerald-600 text-white px-2 py-1.5 rounded-xl font-bold hover:bg-emerald-700 shadow-sm transition-all flex flex-row items-center justify-center gap-1.5 disabled:opacity-50 text-center leading-tight flex-1"
              >
                {loading ? <Loader2 className="w-4 h-4 shrink-0 animate-spin" /> : <Mail className="w-4 h-4 shrink-0" />}
                <span className="text-xs">{loading ? "Сохранение..." : "Сохранить в аккаунте"}</span>
              </button>
            </div>`
  ]
]);

console.log("\nПравка применена успешно.");