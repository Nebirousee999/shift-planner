import { useNavigate, useLocation, Link } from "react-router-dom";

// Явно описываем тип для ссылок, чтобы TypeScript не ругался
type FooterLink = {
  label: string;
  href: string;
  static?: boolean; // Флаг для статических HTML-страниц
};

type FooterColumn = {
  title: string;
  links: FooterLink[];
};

const COLUMNS: FooterColumn[] = [
  {
    title: "Продукт",
    links: [
      { label: "Возможности", href: "/#features" },
      { label: "Калькулятор", href: "/calc" },
      { label: "Демо-режим", href: "/demo/dashboard" },
      { label: "Тарифы", href: "/#pricing" },
      { label: "Вопросы", href: "/#faq" },
      { label: "Как работает", href: "/#how" },
    ],
  },
  {
    title: "Статьи",
    links: [
      // Если статьи у вас лежат как статические HTML — ставим static: true.
      // Если это React-компоненты (BlogArticlePage) — уберите static: true.
      { label: "Сколько смен при 2/2", href: "/blog/skolko-smen-v-mesyace-pri-grafike-2-2", static: true },
      { label: "Оплата ночных часов", href: "/blog/oplata-nochnyh-chasov-v-2026", static: true },
      { label: "Какой график выбрать", href: "/blog/kakoi-grafik-smen-vybrat", static: true },
      { label: "Табель Т-13", href: "/blog/tabel-ucheta-rabochego-vremeni-smennyi-grafik", static: true },
    ],
  },
  {
    title: "Полезное",
    links: [
      { label: "Норма рабочего времени", href: "/norma-rabochego-vremeni/", static: true },
      { label: "График 2/2", href: "/grafik-2-2/", static: true },
      { label: "Ночные смены", href: "/nochnye-smeny/", static: true },
    ],
  },
  {
    title: "Компания",
    links: [
      { label: "О нас", href: "/about" },
      { label: "Контакты", href: "/#support" },
    ],
  },
  {
    title: "Документы",
    links: [
      { label: "Политика конфиденциальности", href: "/privacy" },
      { label: "Пользовательское соглашение", href: "/terms" },
      { label: "Оферта", href: "/offer" },
    ],
  },
];

export default function LandingFooter() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const scrollTo = (href: string) => {
    if (href === "/#support" || href === "#support") {
      window.dispatchEvent(new Event("open-support-chat"));
      return;
    }
    if (href.includes("#")) {
      const hash = href.substring(href.indexOf("#"));
      const isHomePage = pathname === "/" || pathname === "/welcome";
      if (isHomePage) {
        document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
      } else {
        navigate("/", { state: { scrollTo: hash } });
      }
    }
  };

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <img src="/favicon.svg" alt="Логотип" className="w-8 h-8 object-contain" />
              <span className="font-bold text-slate-900">Планировщик</span>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              Смены, отпуска и документы для небольших команд.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h4 className="font-semibold text-slate-900 text-sm mb-3">
                {col.title}
              </h4>
              <ul className="space-y-2">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.href.includes("#") ? (
                      /* 1. Якорные ссылки для скролла */
                      <a
                        href={l.href}
                        onClick={(e) => {
                          e.preventDefault();
                          scrollTo(l.href);
                        }}
                        className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
                      >
                        {l.label}
                      </a>
                    ) : l.static ? (
                      /* 2. Статические страницы (полная перезагрузка) */
                      <a
                        href={l.href}
                        className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
                      >
                        {l.label}
                      </a>
                    ) : (
                      /* 3. SPA-страницы (навигация без перезагрузки) */
                      <Link
                        to={l.href}
                        className="text-sm text-slate-500 hover:text-slate-900 transition-colors"
                      >
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 pt-6 border-t border-slate-100 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 text-center">
          <div>© {new Date().getFullYear()} Планировщик смен · Все права защищены</div>
          <div>ИП Приходько Сергей Сергеевич · ИНН 701729214964 · ОГРНИП 323470400073210</div>
          <div className="mt-1">Сделано с ❤️ для малого бизнеса</div>
        </div>
      </div>
    </footer>
  );
}