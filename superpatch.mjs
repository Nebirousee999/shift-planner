// superpatch.mjs
// Правка: Добавление кнопки "Глаз" для пароля и функции "Восстановить пароль" при ошибке на странице входа.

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

patchFile("frontend/src/pages/LoginPage.tsx", [
  // 1. Добавляем иконки Eye и EyeOff в импорты
  [
    `import {
  CalendarDays,
  Mail,
  Lock,
  User as UserIcon,
  Building2,
  ArrowRight,
} from "lucide-react";`,
    `import {
  CalendarDays,
  Mail,
  Lock,
  User as UserIcon,
  Building2,
  ArrowRight,
  Eye,
  EyeOff,
} from "lucide-react";`
  ],

  // 2. Добавляем стейты для отображения пароля, загрузки и успешной отправки
  [
    `  const [mode, setMode] = useState<"login" | "register">("login");
  const navigate = useNavigate();
  const { login, register: registerUser, loading, error } = useAuth();`,
    `  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const navigate = useNavigate();
  const { login, register: registerUser, loading, error } = useAuth();`
  ],

  // 3. Добавляем функцию восстановления пароля (как в NavBar)
  [
    `  const onLogin = async (data: LoginForm) => {`,
    `  const handleResetPassword = async (emailToReset: string) => {
    if (!emailToReset) {
      alert("Сначала введите ваш Email в поле выше");
      return;
    }
    setResetting(true);
    try {
      const base = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";
      const res = await fetch(\`\${base}/auth/reset-password\`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailToReset.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => null);
      if (data?.mailSent === false) {
        alert("Не удалось отправить письмо — смотрите консоль бэкенда.");
        return;
      }
      setResetSent(true);
    } catch (e: any) {
      console.error("❌ handleResetPassword:", e);
      alert("Ошибка отправки пароля: " + (e?.message ?? e));
    } finally {
      setResetting(false);
    }
  };

  const onLogin = async (data: LoginForm) => {`
  ],

  // 4. Добавляем кнопку "Глаз" в поле ввода пароля и изменяем его тип
  [
    `                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type="password"
                    {...loginForm.register("password")}
                    className="w-full !pl-10"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </div>`,
    `                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type={showPassword ? "text" : "password"}
                    {...loginForm.register("password")}
                    className="w-full !pl-10 !pr-10"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>`
  ],

  // 5. Модифицируем блок с ошибкой, добавляя кнопку восстановления
  [
    `              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl hover:bg-brand-700 disabled:opacity-50 text-sm font-medium shadow-sm hover:shadow transition-all"
              >
                {loading ? (
                  "Вход..."
                ) : (
                  <>
                    Войти
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>`,
    `              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 flex flex-col gap-2">
                  <div>{typeof error === 'string' ? error : "Неверный email или пароль"}</div>
                  
                  {!resetSent ? (
                    <button
                      type="button"
                      onClick={() => handleResetPassword(loginForm.getValues("email"))}
                      disabled={resetting || !loginForm.getValues("email")}
                      className="self-start text-xs font-semibold underline hover:text-red-900 disabled:opacity-50 transition-colors"
                    >
                      {resetting ? "Отправляем..." : "Восстановить пароль"}
                    </button>
                  ) : (
                    <div className="text-xs text-emerald-700 font-medium bg-emerald-50 p-2 rounded border border-emerald-200">
                      Новый пароль отправлен на почту!
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl hover:bg-brand-700 disabled:opacity-50 text-sm font-medium shadow-sm hover:shadow transition-all"
              >
                {loading ? (
                  "Вход..."
                ) : (
                  <>
                    Войти
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>`
  ]
]);

console.log("\nПравка применена успешно.");