// superpatch.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname, join } from "path";

const normalizeLF = (s) => s.replace(/\r\n/g, "\n");

// 1. Проверяем, какие страницы реально существуют в папке public
const publicDir = resolve(process.cwd(), "frontend/public");
const allSchedules = [
  { label: "График 2/2", slug: "grafik-2-2" },
  { label: "График 3/3", slug: "grafik-3-3" },
  { label: "Сутки через трое (1/3)", slug: "grafik-sutki-cherez-troe" },
  { label: "Сутки через сутки (1/1)", slug: "grafik-sutki-cherez-sutki" },
  { label: "Сутки через двое (1/2)", slug: "grafik-sutki-cherez-dvoe" },
  { label: "График 5/2", slug: "grafik-5-2" },
  { label: "График 4/4", slug: "grafik-4-4" },
  { label: "День-ночь-отсыпной-выходной", slug: "grafik-den-noch-otsypnoy-vyhodnoy" },
  { label: "2 дня / 2 ночи / 2 выходных", slug: "grafik-2-dnya-2-nochi" },
  { label: "Только ночные 2/2", slug: "grafik-nochnye-2-2" },
  { label: "График 2/2/3", slug: "grafik-2-2-3" },
  { label: "График 6/1", slug: "grafik-6-1" },
  { label: "График 5/5", slug: "grafik-5-5" },
  { label: "График 4/2", slug: "grafik-4-2" },
  { label: "График 3/2", slug: "grafik-3-2" },
  { label: "Смены по 12 часов", slug: "grafik-12-chasov" },
  { label: "Ночные смены", slug: "nochnye-smeny" },
  { label: "Графики на 2027 год", slug: "grafik-na-2027" },
  { label: "Норма рабочего времени", slug: "norma-rabochego-vremeni" },
];

// Фильтруем только те, у которых есть папка в public (защита от 404)
const existingSchedules = allSchedules.filter(item => {
  const dirPath = join(publicDir, item.slug);
  return existsSync(dirPath);
});

console.log(`Найдено реальных страниц для чипсов: ${existingSchedules.length} из ${allSchedules.length}`);

// ИСПРАВЛЕНИЕ: Выносим JSON.stringify отдельно, используя обычную конкатенацию строк вместо вложенных шаблонов
const schedulesJson = JSON.stringify(
  existingSchedules.map(i => ({ label: i.label, href: "/" + i.slug + "/" })), 
  null, 
  2
);

// 2. Создаем компонент PopularSchedules.tsx
const componentPath = resolve(process.cwd(), "frontend/src/components/PopularSchedules.tsx");
const componentCode = `// Внимание: этот файл перезаписывается скриптом superpatch.mjs.
// Если хотите внести правки вручную, удалите этот комментарий.
const POPULAR_SCHEDULES = ${schedulesJson};

export default function PopularSchedules() {
  if (POPULAR_SCHEDULES.length === 0) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
        <h3 className="font-bold text-lg text-slate-900 mb-4">Популярные графики смен</h3>
        <div className="flex flex-wrap gap-2">
          {POPULAR_SCHEDULES.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex items-center px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 hover:text-slate-900 hover:border-slate-300 transition-colors shadow-sm"
            >
              {item.label}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
`;

mkdirSync(dirname(componentPath), { recursive: true });
writeFileSync(componentPath, componentCode, "utf8");
console.log("✓ Создан компонент frontend/src/components/PopularSchedules.tsx");

// 3. Патчим LandingPage.tsx
const pagePath = resolve(process.cwd(), "frontend/src/pages/LandingPage.tsx");

if (!existsSync(pagePath)) {
  console.error(`✗ Файл не найден: frontend/src/pages/LandingPage.tsx`);
  process.exit(1);
}

const raw = readFileSync(pagePath, "utf8");
const hadCRLF = raw.includes("\r\n");
let content = normalizeLF(raw);

// Добавляем импорт, если его еще нет
const importStatement = `import PopularSchedules from "../components/PopularSchedules";\n`;
if (!content.includes("PopularSchedules")) {
  const importRegex = /^import\s+.*$/gm; // Флаг g на месте
  let match;
  let lastIndex = 0;
  while ((match = importRegex.exec(content)) !== null) {
    lastIndex = match.index + match[0].length;
  }
  content = content.slice(0, lastIndex) + "\n" + importStatement + content.slice(lastIndex);
}

// Внедряем компонент перед футером (защита от дублей)
if (!content.includes("<PopularSchedules />")) {
  const footerRegex = /<(?:Landing)?Footer[^>]*\/>/; 
  if (footerRegex.test(content)) {
    content = content.replace(footerRegex, `<PopularSchedules />\n      $&`);
    console.log("✓ Компонент внедрен перед футером в LandingPage.tsx");
  } else {
    console.warn("⚠ Не найден тег футера в LandingPage.tsx. Пожалуйста, вставьте <PopularSchedules /> вручную в нужное место.");
  }
} else {
  console.log("ℹ Компонент <PopularSchedules /> уже есть в LandingPage.tsx, пропускаем.");
}

// Сохраняем
const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
writeFileSync(pagePath, finalContent, "utf8");
console.log("✓ LandingPage.tsx обновлен.");

console.log("\nГотово! Перезапустите Vite, если он не подхватил изменения автоматически.");