import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ArrowRight } from "lucide-react";
import { blogArticles, CATEGORIES } from "../data/blogData";
import type { Category } from "../data/blogData";
import LandingHeader from "../components/landing/LandingHeader";
import LandingFooter from "../components/landing/LandingFooter";

export default function BlogPage() {
  const [active, setActive] = useState<Category | "all">("all");
  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Блог о графиках смен: ТК РФ, зарплата, планирование — Планировщик смен";

    let metaEl = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    let created = false;
    if (!metaEl) {
      metaEl = document.createElement("meta");
      metaEl.name = "description";
      document.head.appendChild(metaEl);
      created = true;
    }
    const prevDesc = metaEl.content;
    metaEl.content = "Статьи о составлении графиков смен: нормы ТК РФ, оплата ночных и сверхурочных, расчёт зарплаты, шаблоны Excel. Практика для малого бизнеса.";

    const linkCanonical = document.createElement("link");
    linkCanonical.setAttribute("rel", "canonical");
    linkCanonical.setAttribute("href", "https://shift-planner.ru/blog");
    document.head.appendChild(linkCanonical);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "Блог Планировщика смен",
      url: "https://shift-planner.ru/blog",
      blogPost: blogArticles.map((a) => ({
        "@type": "BlogPosting",
        headline: a.title,
        url: `https://shift-planner.ru/blog/${a.slug}`,
        datePublished: a.date,
        image: "https://shift-planner.ru/og-cover.png",
      })),
    };
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);

    return () => {
      document.title = prevTitle;
      if (created && metaEl) document.head.removeChild(metaEl);
      else if (metaEl) metaEl.content = prevDesc;
      document.head.removeChild(script);
      document.head.removeChild(linkCanonical);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <LandingHeader />
      <main className="max-w-4xl mx-auto px-4 py-12 sm:py-20">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-sm font-semibold mb-6">
            <BookOpen className="w-4 h-4" /> База знаний
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 mb-4 leading-tight">Блог о графиках смен и планировании</h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Полезные статьи о составлении графиков смен, трудовом законодательстве и кадровом учете.
          </p>
        </div>

        
        <div className="flex gap-2 overflow-x-auto pb-4 mb-8">
          <button onClick={() => setActive("all")} className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${active === "all" ? "bg-brand-600 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>Все</button>
          {CATEGORIES.map(c => (
            <button key={c.id} onClick={() => setActive(c.id)} className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${active === c.id ? "bg-brand-600 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{c.title}</button>
          ))}
        </div>

        {CATEGORIES.map(c => {
          const list = blogArticles.filter(a => a.category === c.id);
          if (list.length === 0) return null;
          return (
            <section key={c.id} className={active !== "all" && active !== c.id ? "hidden" : ""}>
              <h2 className="text-2xl font-bold text-slate-900 mb-6 mt-10">{c.title}</h2>
              <div className="grid gap-6">
                {list.map((article) => (
                  <Link 
                    key={article.slug} 
                    to={`/blog/${article.slug}`}
                    className="group bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md hover:border-brand-300 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-md">{c.title}</span>
                        <span className="text-xs text-slate-400 font-medium">{new Date(article.date).toLocaleDateString("ru-RU")} · {article.readTime}</span>
                      </div>
                      <h3 className="text-xl font-semibold text-slate-900 mb-2 group-hover:text-brand-600 transition-colors">
                        {article.title}
                      </h3>
                      <p className="text-slate-600 text-sm line-clamp-2">{article.description}</p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center shrink-0 group-hover:bg-brand-50 transition-colors">
                      <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-brand-600" />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
  {/* Блок популярных графиков */}
        <div className="mt-16 pt-10 border-t border-slate-200">
          <h2 className="text-xl font-bold text-slate-900 mb-6 text-center">Популярные графики смен</h2>
          <div className="flex flex-wrap justify-center gap-3">
            <a href="/grafik-2-2/" className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:text-brand-600 hover:border-brand-300 shadow-sm transition-all">График 2/2</a>
            <a href="/grafik-3-3/" className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:text-brand-600 hover:border-brand-300 shadow-sm transition-all">График 3/3</a>
            <a href="/grafik-sutki-cherez-troe/" className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:text-brand-600 hover:border-brand-300 shadow-sm transition-all">Сутки через трое</a>
            <a href="/grafik-5-2/" className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:text-brand-600 hover:border-brand-300 shadow-sm transition-all">График 5/2</a>
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
