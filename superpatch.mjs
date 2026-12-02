// superpatch.mjs
// Финальный фикс для DocumentsPage.tsx (обход ошибки orgName).

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const filePath = resolve(process.cwd(), "frontend/src/pages/DocumentsPage.tsx");
if (!existsSync(filePath)) {
  console.error(`✗ Файл не найден: ${filePath}`);
  process.exit(1);
}

let content = readFileSync(filePath, "utf8");
const hadCRLF = content.includes("\r\n");
content = content.replace(/\r\n/g, "\n");
let applied = 0;

const patches = [
  // 1. Изменяем сигнатуру runGenerateCore
  [
    `  const runGenerateCore = async () => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = buildFinalParams();`,
    `  const runGenerateCore = async (paramsOverride?: Record<string, any>) => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = paramsOverride || buildFinalParams();`
  ],
  
  // 2. Изменяем сигнатуру runCustomCore
  [
    `  const runCustomCore = async () => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = buildFinalParams();`,
    `  const runCustomCore = async (paramsOverride?: Record<string, any>) => {
    if (!selected) return;
    isSubmittingRef.current = true;
    setGenerating(true);
    try {
      const params = paramsOverride || buildFinalParams();`
  ],
  
  // 3. Изменяем runPending, чтобы он принимал параметры
  [
    `  const runPending = async () => {
    if (pendingAction === "generate") await runGenerateCore();
    else if (pendingAction === "generateCustom") await runCustomCore();
    else if (pendingAction === "generateBatch") await runBatchCore();
    setPendingAction(null);
  };`,
    `  const runPending = async (paramsOverride?: Record<string, any>) => {
    if (pendingAction === "generate") await runGenerateCore(paramsOverride);
    else if (pendingAction === "generateCustom") await runCustomCore(paramsOverride);
    else if (pendingAction === "generateBatch") await runBatchCore();
    setPendingAction(null);
  };`
  ],
  
  // 4. Обновляем handleAttachEmail (регистрация)
  [
    `      localStorage.removeItem("activeLocationId");

      setShowEmailPanel(false);
      await runPending();`,
    `      localStorage.removeItem("activeLocationId");

      // Загружаем актуальную организацию, чтобы избежать ошибки "Не заполнено обязательное поле: orgName"
      const newOrg = await organizationApi.get().catch(() => null);
      if (newOrg) setOrg(newOrg);

      const updatedParams = { ...formValues };
      if (newOrg?.name) updatedParams.orgName = newOrg.name;
      if (newOrg?.city) updatedParams.city = newOrg.city;
      if (newOrg?.directorName || data.user?.name) updatedParams.directorName = newOrg?.directorName || data.user?.name;
      if (newOrg?.inn) updatedParams.orgInn = newOrg.inn;
      if (newOrg?.legalAddress) updatedParams.orgAddress = newOrg.legalAddress;

      setShowEmailPanel(false);
      await runPending(updatedParams);`
  ],
  
  // 5. Обновляем handleLogin (вход) — здесь учитываем наличие api.defaults.adapter
  [
    `      // Сбрасываем гостевой адаптер, чтобы запросы пошли на реальный бэкенд
      api.defaults.adapter = undefined;

      setShowEmailPanel(false);
      await runPending();`,
    `      // Сбрасываем гостевой адаптер, чтобы запросы пошли на реальный бэкенд
      api.defaults.adapter = undefined;

      // Загружаем актуальную организацию, чтобы избежать ошибки "Не заполнено обязательное поле: orgName"
      const newOrg = await organizationApi.get().catch(() => null);
      if (newOrg) setOrg(newOrg);

      const updatedParams = { ...formValues };
      if (newOrg?.name) updatedParams.orgName = newOrg.name;
      if (newOrg?.city) updatedParams.city = newOrg.city;
      if (newOrg?.directorName || data.user?.name) updatedParams.directorName = newOrg?.directorName || data.user?.name;
      if (newOrg?.inn) updatedParams.orgInn = newOrg.inn;
      if (newOrg?.legalAddress) updatedParams.orgAddress = newOrg.legalAddress;

      setShowEmailPanel(false);
      await runPending(updatedParams);`
  ]
];

for (const [from, to] of patches) {
  const fromN = from.replace(/\r\n/g, "\n");
  const toN = to.replace(/\r\n/g, "\n");
  
  if (!content.includes(fromN)) {
    console.error(`✗ Паттерн не найден:\n---\n${fromN}\n---`);
    process.exit(1);
  }
  content = content.replace(fromN, toN);
  applied++;
}

const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
writeFileSync(filePath, finalContent, "utf8");
console.log(`✓ DocumentsPage.tsx — успешно применено замен: ${applied}`);