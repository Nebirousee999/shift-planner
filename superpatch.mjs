// superpatch.mjs
// Правка: Прокрутка и подсветка панели NavBar при повторном клике на Excel в демо.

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

// ─── 1. ФРОНТЕНД: TeamPage.tsx ─────────────────────────────
patchFile("frontend/src/pages/TeamPage.tsx", [
  // Перехватываем клик по label, чтобы не открывать проводник в демо
  [
    `              <label className="inline-flex items-center gap-1.5 text-xs bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {batchFile ? "Заменить файл" : "Загрузить Excel"}
                <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onUploadExcel} className="hidden" />
              </label>`,
    `              <label 
                onClick={(e) => {
                  if (isDemo) {
                    e.preventDefault();
                    window.dispatchEvent(new Event("show-guest-login"));
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {batchFile ? "Заменить файл" : "Загрузить Excel"}
                <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onUploadExcel} className="hidden" />
              </label>`
  ]
]);

// ─── 2. ФРОНТЕНД: NavBar.tsx ───────────────────────────────
patchFile("frontend/src/components/NavBar.tsx", [
  // 1. Добавляем стейт для подсветки
  [
    `  const [resetting, setResetting] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);`,
    `  const [resetting, setResetting] = useState(false);
  const [highlightPanel, setHighlightPanel] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);`
  ],

  // 2. Обновляем слушатель события
  [
    `  useEffect(() => {
    const openGuestLogin = () => focusEmailInput();
    window.addEventListener("show-guest-login", openGuestLogin);
    return () => window.removeEventListener("show-guest-login", openGuestLogin);
  }, []);`,
    `  useEffect(() => {
    const openGuestLogin = () => {
      if (showEmailInput) {
        // Панель уже открыта — скроллим наверх и мигаем
        window.scrollTo({ top: 0, behavior: "smooth" });
        setHighlightPanel(true);
        setTimeout(() => setHighlightPanel(false), 2000);
      } else {
        focusEmailInput();
      }
    };
    window.addEventListener("show-guest-login", openGuestLogin);
    return () => window.removeEventListener("show-guest-login", openGuestLogin);
  }, [showEmailInput]);`
  ],

  // 3. Применяем класс подсветки к баннеру
  [
    `  const guestBanner = isGuest && !emailAttached && (
    <div className="bg-amber-50 border-b border-amber-200 w-full shadow-sm">`,
    `  const guestBanner = isGuest && !emailAttached && (
    <div className={\`bg-amber-50 border-b border-amber-200 w-full shadow-sm transition-all duration-300 \${
      highlightPanel ? "ring-4 ring-amber-400 ring-inset animate-pulse" : ""
    }\`}>`
  ]
]);

console.log("\nПравка применена успешно.");