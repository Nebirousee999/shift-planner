// superpatch.mjs
// Правка: Добавление ссылки на хаб норм на лендинг и проверка ссылки в калькуляторе.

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

// ─── 1. ЛЕНДИНГ: Ссылка на хаб в блоке популярных графиков ─────────────
patchFile("frontend/src/pages/LandingPage.tsx", [
  [
    `              <a 
                href="/grafik-na-2027/" 
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-600 hover:text-brand-600 hover:border-brand-300 transition-colors shadow-sm"
              >
                Графики на 2027 год
              </a>`,
    `              <a 
                href="/grafik-na-2027/" 
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-600 hover:text-brand-600 hover:border-brand-300 transition-colors shadow-sm"
              >
                Графики на 2027 год
              </a>
              <a 
                href="/norma-rabochego-vremeni/" 
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-600 hover:text-brand-600 hover:border-brand-300 transition-colors shadow-sm font-semibold"
              >
                Норма рабочего времени по месяцам
              </a>`
  ]
]);

// ─── 2. КАЛЬКУЛЯТОР: Ссылка на месяц в блоке статистики ─────────────
patchFile("frontend/src/pages/CalculatorPage.tsx", [
  [
    `                    <div className="flex flex-col items-center">
                      <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Норма</span>
                      <span className="font-bold text-slate-900">{viewMode === 'year' ? yearData.totalNorm : getNorm(currentMonth.getFullYear(), currentMonth.getMonth())} ч.</span>
                    </div>`,
    `                    <div className="flex flex-col items-center">
                      <span className="text-[10px] text-slate-500 uppercase font-semibold mb-0.5">Норма</span>
                      {viewMode === 'year' ? (
                        <span className="font-bold text-slate-900">{yearData.totalNorm} ч.</span>
                      ) : (
                        <a 
                          href={\`/norma-rabochego-vremeni/\${["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"][currentMonth.getMonth()]}-\${currentMonth.getFullYear()}/\`}
                          className="font-bold text-brand-600 hover:underline hover:text-brand-700 transition-colors"
                          title="Подробнее о норме часов и календаре"
                        >
                          {getNorm(currentMonth.getFullYear(), currentMonth.getMonth())} ч.
                        </a>
                      )}
                    </div>`
  ]
]);

console.log("\nПравка применена успешно.");