// superpatch.mjs
// Правка: Удаление дубля перелинковки на лендинге, замена <a> на <Link> и унификация текста в PopularSchedules.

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

// ─── 1. LANDINGPAGE.TSX ───────────────────────────────────────────
const landingPath = resolve(process.cwd(), "frontend/src/pages/LandingPage.tsx");
let landingContent = readFileSync(landingPath, "utf8");

// 1.1 Удаляем ручной блок перелинковки (от комментария до </section>)
const blockStart = landingContent.indexOf("{/* Блок перелинковки на лендинги */}");
if (blockStart !== -1) {
  const sectionEnd = landingContent.indexOf("</section>", blockStart);
  if (sectionEnd !== -1) {
    // Вырезаем весь блок и оставляем только компонент PopularSchedules
    landingContent = landingContent.slice(0, blockStart) + landingContent.slice(sectionEnd + 10).trim();
    console.log("  [+] Удален дублирующий ручной блок перелинковки");
  }
}

// 1.2 Исправляем <a> на <Link> в блоке "Полезные статьи"
const articleLinks = [
  { old: `<a href="/blog/kakoi-grafik-smen-vybrat"`, new: `<Link to="/blog/kakoi-grafik-smen-vybrat"` },
  { old: `<a href="/blog/kak-sostavit-grafik-smen-na-mesyac"`, new: `<Link to="/blog/kak-sostavit-grafik-smen-na-mesyac"` },
  { old: `<a href="/blog/grafik-smen-v-excel-shablon"`, new: `<Link to="/blog/grafik-smen-v-excel-shablon"` },
  { old: `<a href="/blog/skolko-smen-v-mesyace-pri-grafike-2-2"`, new: `<Link to="/blog/skolko-smen-v-mesyace-pri-grafike-2-2"` }
];

for (const link of articleLinks) {
  if (landingContent.includes(link.old)) {
    landingContent = landingContent.replace(link.old, link.new);
    // Заменяем соответствующий закрывающий тег
    const idx = landingContent.indexOf(link.new);
    const closeIdx = landingContent.indexOf("</a>", idx);
    if (closeIdx !== -1) {
      landingContent = landingContent.slice(0, closeIdx) + "</Link>" + landingContent.slice(closeIdx + 4);
    }
  }
}
console.log("  [+] Теги <a> в блоке «Полезные статьи» заменены на <Link>");

// Записываем обновленный LandingPage
const hadCRLFLanding = readFileSync(landingPath, "utf8").includes("\r\n");
const finalLanding = hadCRLFLanding ? landingContent.replace(/\n/g, "\r\n") : landingContent;
writeFileSync(landingPath, finalLanding, "utf8");
console.log(`✓ frontend/src/pages/LandingPage.tsx — обновлен`);

// ─── 2. POPULARSCHEDULES.TSX ──────────────────────────────────────
patchFile("frontend/src/components/PopularSchedules.tsx", [
  [
    `    "label": "Норма рабочего времени",`,
    `    "label": "Норма рабочего времени по месяцам",`
  ]
]);

console.log("\nПравка применена успешно.");