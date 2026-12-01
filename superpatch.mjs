// superpatch.mjs
// Проверка и фикс трекинга экспорта табеля + логи для отладки
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function patchFile(relPath, patcher) {
  const full = path.join(__dirname, relPath);
  if (!fs.existsSync(full)) { console.log(`[SKIP] ${relPath} не найден`); return; }
  const original = fs.readFileSync(full, "utf8");
  const isCRLF = original.includes("\r\n");
  let content = isCRLF ? original.replace(/\r\n/g, "\n") : original;
  let result;
  try { result = patcher(content); }
  catch (e) { console.log(`[ERROR] ${relPath}: ${e.message}`); return; }
  if (result !== content) {
    fs.writeFileSync(full, isCRLF ? result.replace(/\n/g, "\r\n") : result, "utf8");
    console.log(`[SAVE] ${relPath}`);
  } else {
    console.log(`[NOOP] ${relPath} — изменений нет`);
  }
}

// ═══════════════════════════════════════════════════
// 1. metrika.ts — добавляем логи для отладки
// ═══════════════════════════════════════════════════
patchFile("frontend/src/lib/metrika.ts", (out) => {
  let changed = false;

  // Добавляем лог в trackEvent
  if (!out.includes("[Metrika] ym не загружен")) {
    out = out.replace(
      'if (typeof window !== "undefined" && typeof window.ym === "function") {',
      'if (typeof window !== "undefined" && typeof window.ym === "function") {\n      console.log(`[Metrika] Отправка цели: ${eventName}`);'
    );
    out = out.replace(
      '  } catch (e) {\n    // Игнорируем ошибки в проде\n  }',
      '  } else {\n    console.warn("[Metrika] ym не загружен, цель не отправлена:", eventName);\n  }\n  } catch (e) {\n    console.error("[Metrika] Ошибка:", e);\n  }'
    );
    changed = true;
  }

  // Добавляем лог в trackOnce
  if (!out.includes("[Metrika] Цель уже отправлена в этой сессии")) {
    out = out.replace(
      '  if (!sessionStorage.getItem(key)) {',
      '  if (sessionStorage.getItem(key)) {\n    console.log(`[Metrika] Цель уже отправлена в этой сессии: ${eventName}`);\n  } else {'
    );
    changed = true;
  }

  if (changed) console.log("  [PATCH] metrika.ts: добавлены отладочные логи");
  return out;
});

// ═══════════════════════════════════════════════════
// 2. TimesheetPage.tsx — возвращаем trackOnce и добавляем успех
// ═══════════════════════════════════════════════════
patchFile("frontend/src/pages/TimesheetPage.tsx", (out) => {
  let changed = 0;

  // Возвращаем trackOnce для клика
  if (out.includes('trackEvent("timesheet_export_click")')) {
    out = out.replace('trackEvent("timesheet_export_click")', 'trackOnce("timesheet_export_click")');
    changed++;
    console.log("  [PATCH] TimesheetPage: export_click возвращен на trackOnce");
  }

  // Добавляем успешный экспорт в doExport
  if (!out.includes('trackEvent("timesheet_export_success")')) {
    const oldDoExport = `      await exportApi.downloadTimesheet(year, month);\n      return true;`;
    const newDoExport = `      await exportApi.downloadTimesheet(year, month);\n      trackEvent("timesheet_export_success");\n      return true;`;
    if (out.includes(oldDoExport)) {
      out = out.replace(oldDoExport, newDoExport);
      changed++;
      console.log("  [PATCH] TimesheetPage: добавлен timesheet_export_success в doExport");
    }

    // Добавляем успешный экспорт в onExport
    const oldOnExport = `    try { await exportApi.downloadTimesheet(year, month); }`;
    const newOnExport = `    try { \n      await exportApi.downloadTimesheet(year, month); \n      trackEvent("timesheet_export_success");\n    }`;
    if (out.includes(oldOnExport)) {
      out = out.replace(oldOnExport, newOnExport);
      changed++;
      console.log("  [PATCH] TimesheetPage: добавлен timesheet_export_success в onExport");
    }
  }

  return out;
});

console.log("\n✅ Готово! Перезапустите Vite (Ctrl+C → npm run dev).");
console.log("   Откройте консоль (F12) и кликните 'Скачать Excel'.");
console.log("   Если увидите '[Metrika] Цель уже отправлена в этой сессии' — закройте вкладку и откройте заново.");