// superpatch.mjs
// Правка: Удаление модалки GuestRegisterModal из демо-режима и возврат красивого экрана выбора (Войти / Начать с чистого листа).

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

// ─── Полная замена GuestApp.tsx ───────────────────────────────────
const guestAppPath = resolve(process.cwd(), "frontend/src/pages/GuestApp.tsx");
const newGuestAppContent = `import { useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { LogIn } from "lucide-react";
import DashboardPage from "./DashboardPage";
import WeeksPage from "./WeeksPage";
import WeekDetailPage from "./WeekDetailPage";
import SwapsPage from "./SwapsPage";
import TeamPage from "./TeamPage";
import AnalyticsPage from "./AnalyticsPage";
import DocumentsPage from "./DocumentsPage";
import TimesheetPage from "./TimesheetPage";
import VacationsPage from "./VacationsPage";
import SickLeavesPage from "./SickLeavesPage";
import HistoryPage from "./HistoryPage";
import TemplatesPage from "./TemplatesPage";

function mapDemoPath(pathname: string): string {
  if (pathname === "/demo" || pathname === "/demo/") return "/dashboard";
  if (pathname.startsWith("/demo/")) {
    const rest = pathname.slice("/demo".length);
    return rest || "/dashboard";
  }
  return "/dashboard";
}

// Молчаливое создание гостевой сессии (без модалки)
const startGuestSession = () => {
  localStorage.setItem("isGuest", "true");
  localStorage.setItem("token", "guest-mock");
  localStorage.setItem("user", JSON.stringify({ id: "guest", name: "Гость", role: "OWNER", orgId: "guest-org" }));
};

export default function GuestApp() {
  const { pathname } = useLocation();

  const isMigrated = localStorage.getItem("guest_migrated") === "true";
  const isLoggedOut = localStorage.getItem("logged_out") === "true";
  const migratedEmail = localStorage.getItem("migrated_email") || "вашим аккаунтом";

  useEffect(() => {
    const ensure = () => {
      const token = localStorage.getItem("token");
      const isGuest = localStorage.getItem("isGuest") === "true";
      const isRealUser = !!token && token !== "guest-mock" && !isGuest;

      // Реальный пользователь — просто выходим из гостевого шелла
      if (isRealUser) {
        window.location.replace(mapDemoPath(window.location.pathname));
        return;
      }

      // Если это чистый новичок (нет флага миграции и нет флага выхода)
      if (!isGuest && !localStorage.getItem("logged_out") && !localStorage.getItem("guest_migrated")) {
        startGuestSession();
      }
    };
    ensure();
    const interval = window.setInterval(ensure, 800);

    document.title = "Демо-режим | Планировщик смен";
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", "noindex, follow");

    return () => window.clearInterval(interval);
  }, []);

  // Показываем экран выбора, если человек только что вышел ИЛИ у него есть сохранения,
  // и при этом он не находится в гостевом режиме (т.е. не нажал "Продолжить в демо")
  const showChoiceScreen = (isMigrated || isLoggedOut) && localStorage.getItem("isGuest") !== "true";

  if (showChoiceScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center border border-slate-200 animate-fade-in">
          <div className="w-16 h-16 bg-brand-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <LogIn className="w-8 h-8 text-brand-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">
            {isLoggedOut ? "Вы вышли из аккаунта" : "Вы уже работали в аккаунте"}
          </h2>
          <p className="text-slate-600 mb-6 text-sm">
            {isLoggedOut ? (
              "Хотите войти снова или посмотреть демо-режим?"
            ) : (
              <>Данные вашего графика сохранены в аккаунте <b>{migratedEmail}</b>.<br/>Пожалуйста, войдите, чтобы продолжить.</>
            )}
          </p>
          <button onClick={() => window.location.href = "/login"} className="w-full inline-flex items-center justify-center gap-2 bg-brand-600 text-white px-6 py-3.5 rounded-xl font-bold hover:bg-brand-700 shadow-sm transition-all">
            <LogIn className="w-5 h-5" /> Войти в аккаунт
          </button>
          <button 
            onClick={() => { 
              localStorage.removeItem("guest_migrated"); 
              localStorage.removeItem("logged_out");
              localStorage.removeItem("migrated_email");
              startGuestSession();
              window.location.reload(); 
            }} 
            className="mt-5 text-xs text-slate-400 hover:text-slate-600 underline font-medium transition-colors"
          >
            Или начать с чистого листа
          </button>
        </div>
      </div>
    );
  }

  if (pathname === "/demo" || pathname === "/demo/") {
    return <Navigate to="/demo/dashboard" replace />;
  }

  return (
    <Routes>
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="weeks" element={<WeeksPage />} />
      <Route path="weeks/:id" element={<WeekDetailPage />} />
      <Route path="swaps" element={<SwapsPage />} />
      <Route path="team" element={<TeamPage />} />
      <Route path="vacations" element={<VacationsPage />} />
      <Route path="sick-leaves" element={<SickLeavesPage />} />
      <Route path="analytics" element={<AnalyticsPage />} />
      <Route path="history" element={<HistoryPage />} />
      <Route path="documents" element={<DocumentsPage />} />
      <Route path="timesheet" element={<TimesheetPage />} />
      <Route path="templates" element={<TemplatesPage />} />
      <Route path="*" element={<Navigate to="/demo/dashboard" replace />} />
    </Routes>
  );
}
`;

writeFileSync(guestAppPath, newGuestAppContent, "utf8");
console.log("✓ frontend/src/pages/GuestApp.tsx — полностью обновлен (убрана модалка, добавлен экран выбора).");

console.log("\n✅ Правка применена успешно.");