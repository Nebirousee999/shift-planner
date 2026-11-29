import { useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import LandingHeader from "../components/landing/LandingHeader";
import LandingFooter from "../components/landing/LandingFooter";
import { api } from "../api/client";
import { blogArticles } from "../data/blogData";
import { trackEvent } from "../lib/metrika";

// Общие классы для красивых статей
const pClass = "text-slate-600 leading-relaxed mb-5 text-base sm:text-lg";
const h2Class = "text-2xl font-bold text-slate-900 mt-12 mb-4";
const h3Class = "text-xl font-semibold text-slate-900 mt-8 mb-3";
const ulClass = "list-disc pl-6 mb-6 space-y-2 text-slate-600 text-base sm:text-lg marker:text-brand-500";
const olClass = "list-decimal pl-6 mb-6 space-y-2 text-slate-600 text-base sm:text-lg marker:text-brand-500 font-medium";
const linkClass = "text-brand-600 font-medium hover:text-brand-700 underline decoration-brand-200 underline-offset-4 transition-colors cursor-pointer";
const imgClass = "w-full h-64 sm:h-80 object-cover rounded-2xl shadow-sm mb-8 mt-4 border border-slate-100";

export default function BlogArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const meta = blogArticles.find((a) => a.slug === slug);

    useEffect(() => {
    if (!slug) return;
    const articleInfo = meta;

    if (articleInfo) {
      const prevTitle = document.title;
      document.title = `${articleInfo.title} — Планировщик смен`;
      
      let metaEl = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
      let created = false;
      if (!metaEl) {
        metaEl = document.createElement("meta");
        metaEl.name = "description";
        document.head.appendChild(metaEl);
        created = true;
      }
      const prevDesc = metaEl.content;
      metaEl.content = articleInfo.description;

      const jsonLdArticle = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": articleInfo.title,
        "description": articleInfo.description,
        "author": { "@type": "Organization", "name": "Планировщик смен" },
        "publisher": { "@type": "Organization", "name": "Планировщик смен", "logo": { "@type": "ImageObject", "url": "https://shift-planner.ru/favicon.svg" } },
        "image": "https://shift-planner.ru/favicon.svg",
        "datePublished": articleInfo.date,
        "url": `https://shift-planner.ru/blog/${slug}`
      };
      
      const linkCanonical = document.createElement("link");
      linkCanonical.setAttribute("rel", "canonical");
      linkCanonical.setAttribute("href", `https://shift-planner.ru/blog/${slug}`);
      document.head.appendChild(linkCanonical);

      const scriptArticle = document.createElement("script");
      scriptArticle.type = "application/ld+json";
      scriptArticle.innerHTML = JSON.stringify(jsonLdArticle);
      document.head.appendChild(scriptArticle);

      return () => {
        document.title = prevTitle;
        if (created && metaEl) document.head.removeChild(metaEl);
        else if (metaEl) metaEl.content = prevDesc;
        document.head.removeChild(scriptArticle);
        document.head.removeChild(linkCanonical);
      };
    }
  }, [slug]);

    const handleRegisterClick = async (source: string, target: string = "/demo/dashboard") => {
    trackEvent("CTA_click", { source });

    if (localStorage.getItem("logged_out") === "true") {
      // Пользователь только что вышел из аккаунта — не гостим молча,
      // пусть GuestApp покажет модалку регистрации
      window.location.href = target;
      return;
    }

    const isGuest = localStorage.getItem("isGuest") === "true";
    const isRealUser = !!localStorage.getItem("token") && !isGuest;
    const hasGuestData = !!localStorage.getItem("guest_db") || !!localStorage.getItem("guest_workspace");
    const isMigrated = localStorage.getItem("guest_migrated") === "true";

    // 0. Реальный пользователь — просто показываем реальное приложение
    if (isRealUser) {
      window.location.href = target.startsWith("/demo") ? (target.replace("/demo", "") || "/dashboard") : target;
      return;
    }

    // 1. Если пользователь уже регистрировался из демо, отправляем его в /demo, 
    // чтобы GuestApp показал экран "Вы уже работали в аккаунте"
    if (isMigrated) {
      localStorage.setItem("isGuest", "true");
      localStorage.setItem("token", "guest-mock");
      localStorage.setItem("user", JSON.stringify({ id: "guest", name: "Гость", role: "OWNER", orgId: "guest-org" }));
      window.location.href = target;
      return;
    }

    // 2. Уже в гостевом режиме с данными — продолжаем без сброса
    if (isGuest && hasGuestData) {
      window.location.href = target;
      return;
    }

    // 3. Новый пользователь — создаём гостевую сессию ЛОКАЛЬНО (без сервера)
    localStorage.setItem("token", "guest-mock");
    localStorage.setItem("user", JSON.stringify({ id: "guest", name: "Гость", role: "OWNER", orgId: "guest-org" }));
    localStorage.setItem("isGuest", "true");
    
    localStorage.removeItem("activeLocationId");
    localStorage.removeItem("guest_workspace");
    localStorage.removeItem("guest_db");
    localStorage.removeItem("guest_db_version");
    localStorage.removeItem("guest_shifts");
    localStorage.removeItem("guestEmailAttached");

    window.location.href = target;
  };

    const renderContent = () => {
    switch (slug) {
      case "kak-izmenit-grafik-raboty-sotrudnikov":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Изменить введённый график сменности можно, если ознакомить сотрудников под роспись не позднее чем за <b>1 месяц</b> (ч. 4 ст. 103 ТК РФ). Если же меняется режим работы (в самом трудовом договоре) — нужно уведомить за <b>2 месяца</b> (ст. 74 ТК РФ).</p>
            </div>
            <p className="text-lg sm:text-xl text-slate-700 leading-relaxed mb-6 font-medium">
              Кадровый учёт — штука строгая. Устной договоренности недостаточно, даже если сотрудник сам просит поменять график. За нарушение сроков уведомления трудовая инспекция может выписать штраф до 50 000 рублей.
            </p>

            <h2 className={h2Class}>Три сценария изменения — и как оформляется каждый</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Что меняется</th>
                    <th className="p-3 border border-slate-200 font-semibold">Срок уведомления</th>
                    <th className="p-3 border border-slate-200 font-semibold">Документ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-slate-200">График сменности на следующий период</td>
                    <td className="p-3 border border-slate-200 text-rose-600 font-medium">За 1 месяц (ст. 103)</td>
                    <td className="p-3 border border-slate-200">Лист ознакомления</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200">Условия труда / Режим работы (ст. 74)</td>
                    <td className="p-3 border border-slate-200 text-rose-600 font-medium">За 2 месяца</td>
                    <td className="p-3 border border-slate-200">Уведомление + допсоглашение</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200">Разово (обмен сменами, подмена)</td>
                    <td className="p-3 border border-slate-200">По согласованию</td>
                    <td className="p-3 border border-slate-200">Заявление сотрудника</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Образец уведомления об изменении графика</h2>
            <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl mb-8">
              <p className="text-slate-600 text-sm mb-1 font-medium">Уважаемый(ая) [ФИО]!</p>
              <p className="text-slate-600 text-sm mb-1">Уведомляем вас о том, что с [дата] в организации изменяется график сменности.</p>
              <p className="text-slate-600 text-sm mb-4">Ваш новый график: [новый график].</p>
              <p className="text-slate-600 text-sm">С уведомлением ознакомлен(а): ___________ (Подпись)</p>
            </div>

            <h2 className={h2Class}>Что делать, если сотрудник против?</h2>
            <p className={pClass}>
              Если меняется график сменности (ст. 103), согласие сотрудника обычно не требуется, достаточно ознакомления. Если же меняется режим работы (ст. 74), а сотрудник отказывается — работодатель обязан предложить ему другую должность. При отсутствии вакансий или отказе — трудовой договор прекращается по п. 7 ч. 1 ст. 77 ТК РФ.
            </p>

            <h2 className={h2Class}>Как автоматизировать ознакомление?</h2>
            <p className={pClass}>
              В <Link to="/demo/dashboard" className={linkClass}>сервисе для планирования графика смен</Link> вы публикуете график в один клик, и сотрудники сразу получают уведомление в мессенджер MAX. Оформлять листы ознакомления вручную больше не нужно.
            </p>
          </>
        );

      case "oplata-nochnyh-chasov-v-2026":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Ночные часы — это время с 22:00 до 06:00. Каждый ночной час оплачивается не менее чем <b>на 20% выше</b> обычной ставки (Постановление Правительства РФ №436 от 04.04.2025, действует вместо утратившего силу №554).</p>
            </div>
            <p className="text-lg sm:text-xl text-slate-700 leading-relaxed mb-6 font-medium">
              Многие статьи-конкуренты до сих пор ссылаются на старое Постановление №554. Если вы обновите локальные акты и будете ссылаться на №436, вы покажете сотрудникам и проверяющим высокую юридическую грамотность.
            </p>

            <h2 className={h2Class}>Как считать доплату: формула и пример</h2>
            <p className={pClass}>
              <b>Формула:</b> Часовая ставка × 20% × Количество ночных часов.
            </p>
            <div className="bg-white border border-slate-200 p-6 rounded-2xl mb-8 shadow-sm">
              <h3 className="font-bold text-slate-900 mb-2">Пример расчёта</h3>
              <ul className="space-y-1 text-slate-600 text-sm mb-4">
                <li>Часовая ставка: <b>350 ₽</b>.</li>
                <li>Смена: <b>20:00 – 08:00</b>.</li>
                <li>Ночные часы: с 22:00 до 06:00 = <b>8 часов</b>.</li>
              </ul>
              <p className="text-brand-700 font-bold">Доплата: 350 × 20% × 8 = 560 ₽.</p>
              <p className="text-slate-500 text-xs mt-2">* Доплата начисляется сверх оклада, она не «съедает» МРОТ.</p>
            </div>

            <h2 className={h2Class}>Ночная смена в праздничный день</h2>
            <p className={pClass}>
              Согласно ст. 153 ТК РФ, работа в праздничный день оплачивается минимум в двойном размере. При этом доплата за ночное время <b>не отменяется</b> и не «поглощается» двойной оплатой. Обе выплаты должны быть начислены отдельно.
            </p>

            <h2 className={h2Class}>Посчитайте ночные в калькуляторе</h2>
            <p className={pClass}>
              В <Link to="/calc" className={linkClass}>калькуляторе графика смен</Link> можно задать процент доплаты за ночные (по умолчанию 20%) и система сама посчитает ночные часы по каждому сотруднику, а также выгрузит табель в Excel.
            </p>
          </>
        );

      case "raschet-zarplaty-pri-smennom-grafike":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Базовая формула зарплаты: <b>Часовая ставка × Количество отработанных часов + Доплаты (ночные, праздничные, сверхурочные)</b>. Главная сложность — правильно вычислить часовую ставку из оклада.</p>
            </div>
            <p className="text-lg sm:text-xl text-slate-700 leading-relaxed mb-6 font-medium">
              Если у сотрудника оклад, а не тарифная ставка, при сменном графике бухгалтеру приходится каждый месяц пересчитывать стоимость часа. Рассмотрим три способа, как это сделать.
            </p>

            <h2 className={h2Class}>Три способа расчёта часовой ставки</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Метод</th>
                    <th className="p-3 border border-slate-200 font-semibold">Формула</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-slate-200">По норме месяца</td>
                    <td className="p-3 border border-slate-200">Оклад / Норма часов в конкретном месяце</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200">По среднемесячной норме</td>
                    <td className="p-3 border border-slate-200">Оклад / (Годовая норма / 12)</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200">По графику сотрудника</td>
                    <td className="p-3 border border-slate-200">Оклад / Часы по графику в месяце</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Сравнение: 2/2 vs 5/2</h2>
            <p className={pClass}>
              При графике 2/2 сотрудник часто работает по 12 часов. В месяце выходит 15 смен (180 часов). При ставке 300 ₽/час он заработает <b>54 000 ₽</b>. При стандартной пятидневке (5/2) в месяце около 22 дней по 8 часов (176 часов) — при той же ставке выйдет <b>52 800 ₽</b>.
            </p>

            <h2 className={h2Class}>Не считайте руками</h2>
            <p className={pClass}>
              В <Link to="/calc" className={linkClass}>калькуляторе графика смен</Link> вы выбираете цикл, ставку и надбавки. Он моментально выдаёт затраты на месяц, а в разделе «Табель» формируется готовая форма для бухгалтерии.
            </p>
          </>
        );

      case "kak-sostavit-grafik-smen-na-mesyac":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Чтобы составить график, нужно: определить цикл (2/2, 3/3), посчитать потребность в людях, распределить выходные по норме 40 часов, учесть отпуска и ознакомить сотрудников за месяц до ввода.</p>
            </div>
            <p className="text-lg sm:text-xl text-slate-700 leading-relaxed mb-6 font-medium">
              Составление графика вручную отнимает часы у управляющего. Если делать это в Excel, любая болезнь сотрудника ломает таблицу. Вот как это работает.
            </p>

            <h2 className={h2Class}>Пошаговая инструкция (6 шагов)</h2>
            <ol className={olClass}>
              <li><b>Определите режим работы:</b> Работаете ли вы круглосуточно? Сколько смен в день (2 или 3)?</li>
              <li><b>Посчитайте людей:</b> Для графика 2/2 нужно минимум 4 человека (2 команды), чтобы обеспечить непрерывность.</li>
              <li><b>Распределите норму:</b> Используйте суммированный учёт (ст. 104 ТК РФ), чтобы переработки в одном месяце компенсировались отдыхом в другом.</li>
              <li><b>Учтите отпуска и больничные:</b> Заранее отметьте утвержденные отпуска и заложите резервного сотрудника.</li>
              <li><b>Проверьте ТК РФ:</b> Отдых между сменами должен быть не менее двойной продолжительности рабочего времени (ст. 108 ТК РФ), а в неделю — не менее 42 часов непрерывного отдыха (ст. 110 ТК РФ). Две смены подряд запрещены.</li>
              <li><b>Ознакомьте за месяц:</b> Согласно ст. 103 ТК РФ, сотрудники должны расписаться за месяц до ввода графика.</li>
            </ol>

            <h2 className={h2Class}>Типичные ошибки</h2>
            <ul className={ulClass}>
              <li>Ставить сотрудника в две смены подряд (это прямое нарушение ТК).</li>
              <li>Оставить сотрудника без 42 часов непрерывного отдыха в неделю (ст. 110 ТК РФ).</li>
              <li>Ознакомить с графиком за неделю или за день, а не за месяц.</li>
            </ul>

            <h2 className={h2Class}>Шаблон графика</h2>
            <p className={pClass}>
              Скачать готовый шаблон в Excel и переделать под себя можно в разделе «Документы» внутри <Link to="/demo/dashboard" className={linkClass}>сервисе для планирования графика смен</Link>. Но помните: современные онлайн-планировщики делают то же самое в 10 раз быстрее и без риска ошибиться в формулах.
            </p>
          </>
        );


      case "sverhurochnye-pri-smennom-grafike-2026":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Базовый лимит — 120 часов в год, при коллективном договоре или отраслевом соглашении — до 240. Не более 4 часов в день. С 121-го часа за год — двойная оплата за все часы сверху.</p>
            </div>
            
            <h2 className={h2Class}>Что изменилось с 1 сентября 2026</h2>
            <p className={pClass}>С 1 сентября 2026 года вступили в силу поправки в ТК РФ, внесённые ФЗ №144-ФЗ от 25.05.2026. Правила учёта и оплаты сверхурочной работы стали жёстче.</p>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Правило</th>
                    <th className="p-3 border border-slate-200 font-semibold">Было</th>
                    <th className="p-3 border border-slate-200 font-semibold">Стало</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-slate-200">Лимит в год</td>
                    <td className="p-3 border border-slate-200">120 часов без исключений</td>
                    <td className="p-3 border border-slate-200 text-rose-600 font-medium">До 240 при колдоговоре</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200">Лимит в день</td>
                    <td className="p-3 border border-slate-200">Не более 4 часов за 2 дня подряд</td>
                    <td className="p-3 border border-slate-200 text-rose-600 font-medium">Не более 4 часов в день</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Условие для 240 часов: только коллективный договор</h2>
            <p className={pClass}>Повышенный лимит в 240 часов возможен, только если он закреплён в коллективном договоре или отраслевом соглашении. Приказа директора или Правил внутреннего трудового распорядка (ПВТР) <b>недостаточно</b>. Без колдоговора лимит остаётся 120 часов.</p>
            <p className={pClass}>Работникам с вредными условиями труда 3.3 и 3.4 класса повышать лимит нельзя — для них жёсткое ограничение в 120 часов.</p>

            <h2 className={h2Class}>Шкала оплаты</h2>
            <p className={pClass}>Оплата сверхурочных при суммированном учёте происходит по итогам учётного периода:</p>
            <ul className={ulClass}>
              <li>До 120 часов (включительно): первые 2 часа за весь период — не менее полуторной ставки, последующие — двойной.</li>
              <li>С 121-го часа (если лимит 240): все часы оплачиваются в двойном размере.</li>
            </ul>
            <p className={pClass}><b>Пример:</b> 150 сверхурочных часов за год = 120 по стандартной шкале (2 часа в 1,5, остальные в 2) + 30 в двойном размере.</p>

            <h2 className={h2Class}>Как считать при суммированном учёте</h2>
            <p className={pClass}>Переработка определяется только по окончании учётного периода. Нельзя считать сверхурочные каждый месяц или неделю. Необходимо сравнить фактически отработанное время с нормой по производственному календарю за этот же период (письмо Минтруда №14-1/ООГ-6854).</p>

            <h2 className={h2Class}>Особые категории</h2>
            <p className={pClass}>Предпенсионеры и работники с вредными условиями 3.1–3.2 класса могут привлекаться к сверхурочным только с их письменного согласия и при наличии медицинского заключения.</p>

            <h2 className={h2Class}>Чек-лист работодателя</h2>
            <ul className={ulClass}>
              <li>Проверить наличие и условия коллективного договора.</li>
              <li>Обновить ПВТР и приказы об учётной политике.</li>
              <li>Пересчитать лимиты и графики с учётом новых норм.</li>
              <li>Настроить точный учёт рабочего времени.</li>
              <li>Проверить оплату за прошлые периоды (нет ли недоплат).</li>
            </ul>

            <h2 className={h2Class}>Частые вопросы</h2>
            <div className="space-y-4 mb-8">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Смена по графику совпала с нормой — это сверхурочные?</p>
                <p className="text-slate-600 text-sm m-0">Нет, сверхурочные — это работа за пределами нормы учётного периода. Работа в пределах графика — это нормальный режим.</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Можно ли заменить оплату отгулом?</p>
                <p className="text-slate-600 text-sm m-0">Только по желанию работника. Замена оплаты сверхурочных повышенным отдыхом не должна быть принудительной.</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Что будет при превышении лимита?</p>
                <p className="text-slate-600 text-sm m-0">Штраф по ст. 5.27 КоАП. При этом оплата сверхурочных всё равно причитается работнику в полном объёме.</p>
              </div>
            </div>
            
            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Калькулятор считает переработки при сменном графике автоматически</p>
              <Link to="/calc" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Открыть калькулятор</Link>
            </div>
          </>
        );

      case "summirovanny-uchet-rabochego-vremeni":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Суммированный учёт вводится, когда нельзя соблюсти норму часов за день или неделю. Учётный период — до года (для вредных условий — до трёх месяцев). Переработки считаются по итогам всего периода.</p>
            </div>

            <h2 className={h2Class}>Что такое суммированный учёт и когда он нужен</h2>
            <p className={pClass}>Пример: кафе работает с 9 до 23, смена 8 часов, но пики неравномерны — неделя получается то 34, то 46 часов. По ст. 104 ТК РФ норма соблюдается за учётный период (месяц, квартал или год).</p>

            <h2 className={h2Class}>Как выбрать учётный период</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Период</th>
                    <th className="p-3 border border-slate-200 font-semibold">Кому подходит</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="p-3 border border-slate-200 font-medium">Месяц</td><td className="p-3 border border-slate-200">Магазины, офисы с ровной загрузкой</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-medium">Квартал</td><td className="p-3 border border-slate-200">Общепит, сезонный бизнес (сглаживает перекосы)</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-medium">Год</td><td className="p-3 border border-slate-200">Непрерывное производство, вахты</td></tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Как посчитать переработки по итогам периода</h2>
            <p className={pClass}><b>Формула:</b> Фактически отработано минус норма по производственному календарю за тот же период.</p>
            <p className={pClass}><b>Пример:</b> За 3 месяца норма 512 ч, отработано 540. Переработка 28 часов: 20 часов полуторно, 8 в двойном размере. Подробнее об оплате сверхурочных читайте в статье <a href="/blog/sverhurochnye-pri-smennom-grafike-2026" className={linkClass}>«Сверхурочные при сменном графике в 2026 году»</a>.</p>

            <h2 className={h2Class}>Недоработка: кто виноват</h2>
            <ul className={ulClass}>
              <li><b>По вине работодателя</b> (график составлен криво) — оплата не ниже средней ставки за недоработанное время.</li>
              <li><b>По вине работника</b> — оплата по меньшей ставке (только за фактически отработанное).</li>
            </ul>

            <h2 className={h2Class}>График и суммированный учёт: как не превысить норму</h2>
            <p className={pClass}>При суммированном учёте график сменности обязателен (ст. 103 ТК РФ). Нельзя планировать переработку заранее — она фиксируется только по факту окончания периода.</p>

            <h2 className={h2Class}>Частые вопросы</h2>
            <div className="space-y-4 mb-8">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Нужен ли отдельный приказ о суммированном учёте?</p>
                <p className="text-slate-600 text-sm m-0">Да, правило о суммированном учёте обязательно закрепляется в Правилах внутреннего трудового распорядка (ПВТР).</p>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">Можно ли установить учётный период год?</p>
                <p className="text-slate-600 text-sm m-0">Да, если условия труда не являются вредными.</p>
              </div>
            </div>
            
            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Сервис считает норму и переработки автоматически по итогам учётного периода</p>
              <Link to="/demo/dashboard" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Попробовать в демо</Link>
            </div>
          </>
        );

      case "rabota-v-praznichnye-dni-pri-smennom-grafike":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Работа в праздничный день оплачивается не менее чем в двойном размере либо заменяется дополнительным выходным. Для сменных при суммированном учёте удваивается только часть смены, выпавшая на праздник, — если смена не выходит за норму.</p>
            </div>

            <h2 className={h2Class}>Ст. 153 ТК РФ: варианты оплаты</h2>
            <p className={pClass}>Работникам с окладом за работу в праздник сверх оклада начисляется одинарная дневная/часовая ставка, если работа была в пределах месячной нормы, и двойная — если смена вышла за норму. Итоговая оплата в обоих случаях — не менее двойной.</p>

            <h2 className={h2Class}>Праздничный + ночной = две доплаты</h2>
            <p className={pClass}>Надбавки не «поглощают» друг друга. Если сотрудник работает ночью в праздник, ему положены обе доплаты: и за ночные часы (не менее 20%), и за праздничные (двойная оплата).</p>

            <h2 className={h2Class}>Праздничный при суммированном учёте</h2>
            <p className={pClass}>Если смена в пределах месячной нормы: вся смена в двойном. Если смена выходит за норму — двойная оплата только за часть смены, выпавшую на праздник. (Пример: смена 12 часов, из них 4 часа в праздник — 4 часа в двойном, 8 в обычном).</p>

            <h2 className={h2Class}>Можно ли привлечь без согласия</h2>
            <p className={pClass}>Согласно ст. 113 ТК РФ, привлечение к работе в праздник допускается с письменного согласия работника. Без согласия можно привлекать только для предотвращения аварий и катастроф. Беременных и несовершеннолетних привлекать к работе в праздник нельзя.</p>

            <h2 className={h2Class}>Отгул вместо денег</h2>
            <p className={pClass}>По желанию работника двойная оплата может быть заменена на дополнительный день отдыха. Выбор всегда за сотрудником, работодатель не может заставить взять отгул вместо денег.</p>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Калькулятор учитывает праздники и ночи автоматически</p>
              <Link to="/calc" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Рассчитать в калькуляторе</Link>
            </div>
          </>
        );

      case "grafik-smennosti-po-tk-rf":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> График сменности — обязательный локальный документ при сменной работе: учёт мнения профсоюза, ознакомление под роспись не позднее чем за месяц, запрет двух смен подряд, соблюдение недельной нормы 40 часов.</p>
            </div>

            <h2 className={h2Class}>Что такое сменная работа и когда она вводится</h2>
            <p className={pClass}>Сменная работа (ст. 103 ТК РФ) вводится, когда длительность производственного процесса превышает допустимую продолжительность ежедневной работы, либо для более эффективного использования оборудования.</p>

            <h2 className={h2Class}>Пять требований ТК РФ к графику</h2>
            <ol className={olClass}>
              <li>Учёт мнения профсоюза (ст. 372 ТК РФ).</li>
              <li>Ознакомление работников под роспись не позднее чем за 1 месяц до введения (ч. 4 ст. 103).</li>
              <li>Запрет работы две смены подряд.</li>
              <li>Соблюдение нормы 40 часов в неделю (для сменных — через суммированный учёт).</li>
              <li>График является приложением к коллективному договору (если он есть).</li>
            </ol>

            <h2 className={h2Class}>Документы: что подготовить</h2>
            <p className={pClass}>Чтобы график был легитимным, понадобятся: приказ об утверждении графика, лист ознакомления сотрудников и сами Правила внутреннего трудового распорядка (ПВТР). За отсутствие графика или неознакомление — штраф по ст. 5.27 КоАП РФ (до 50 000 руб.).</p>

            <h2 className={h2Class}>Образец графика сменности</h2>
            <p className={pClass}>Классический график — это таблица, где по вертикали расположены сотрудники, а по горизонтали — дни месяца. В ячейках проставляются коды (например, Д — дневная, Н — ночная, В — выходной) и часы.</p>
            <p className={pClass}>Вы можете <Link to="/demo/dashboard" className={linkClass}>сгенерировать такой график в демо-режиме</Link> и посмотреть, как он выглядит в современном сервисе.</p>

            <h2 className={h2Class}>Чем грозит нарушение</h2>
            <p className={pClass}>Помимо штрафов от ГИТ, отсутствие графика или ознакомление «задним числом» может привести к судебным спорам, если сотрудник решит оспорить переработки или увольнение.</p>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Составьте график с проверкой на нормы ТК РФ</p>
              <Link to="/demo/dashboard" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Попробовать бесплатно</Link>
            </div>
          </>
        );

      case "grafik-smen-v-excel-shablon":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Шаблон выручает на 1–3 сотрудниках со стабильным циклом. От 5 человек с ночами, отпусками и переработками ручной пересчёт начинает давать ошибки — покажем, где именно.</p>
            </div>

            <h2 className={h2Class}>Как сделать график смен в Excel за 10 минут</h2>
            <ol className={olClass}>
              <li>В столбцах — дни месяца, в строках — сотрудники.</li>
              <li>Введите коды смен: «Д» (дневная), «Н» (ночная), «В» (выходной), «12» (если по 12 часов).</li>
              <li>Используйте формулу <b>СУММЕСЛИ</b> для подсчёта часов в конце строки.</li>
              <li>Настройте условное форматирование для выделения выходных красным цветом.</li>
            </ol>

            <h2 className={h2Class}>Скачать шаблон</h2>
            <p className={pClass}>Самый простой шаблон — это просто сетка с датами. Его можно скачать на любом сайте, но он не защитит вас от ошибок. <Link to="/calc" className={linkClass}>Умный калькулятор графиков</Link> сам расставит смены по циклу и посчитает часы.</p>

            <h2 className={h2Class}>Где Excel ломается</h2>
            <ul className={ulClass}>
              <li><b>Пересчёт нормы:</b> при переносе смены формулы «едут», и часы считаются неверно.</li>
              <li><b>Ночные и праздничные:</b> считать их вручную — гарантированная ошибка в зарплате.</li>
              <li><b>Отпуска:</b> один внезапный больничный рушит раскладку на неделю вперёд.</li>
              <li><b>Связь с командой:</b> сотрудникам приходится делать скриншоты таблицы и присылать в WhatsApp.</li>
            </ul>

            <h2 className={h2Class}>Когда переходить в сервис</h2>
            <p className={pClass}>Если у вас до 3 человек и неизменный цикл — Excel справится. Но как только появляются ночные смены, несколько точек или текучка — автоматизация окупается в первый же месяц, экономя вам нервы.</p>
            
            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Попробуйте автоматический планировщик</p>
              <Link to="/demo/dashboard" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Открыть демо</Link>
            </div>
          </>
        );

      case "grafik-smen-dlya-2-3-4-sotrudnikov":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> На 2 сотрудников непрерывный режим без переработок невозможен — нужен 5/2 со взаимоподменой или подмена. 4 человека — минимальная золотая численность для честного 2/2: две пары чередуются, отпуска закрываются.</p>
            </div>

            <h2 className={h2Class}>2 сотрудника: как выжить без переработок</h2>
            <p className={pClass}>Сделать непрерывный график 2/2 на двоих невозможно по ТК РФ. Если работать без выходных, каждому выйдет 15 смен по 12 часов — это грубое нарушение. Варианты: сократить часы работы точки, нанять третьего или использовать смены по 8 часов (5/2).</p>

            <h2 className={h2Class}>3 сотрудника: математика и реальность</h2>
            <p className={pClass}>Трое могут закрыть 2/2, если работать по 8 часов (21 смена в месяц). Но первый же отпуск ломает схему. Практический совет — иметь «дежурного» резервиста или использовать график сутки через двое.</p>

            <h2 className={h2Class}>4 сотрудника: золотая численность</h2>
            <p className={pClass}>Две пары чередуются (2/2). Никто не работает две смены подряд, а отпуска закрываются партнёром по паре. Это идеальный формат для кафе и магазинов (например, <a href="/grafik-2-2/" className={linkClass}>график 2/2</a> или <a href="/grafik-4-4/" className={linkClass}>4/4</a>).</p>
            <p className={pClass}>Посмотреть живой пример такого графика для 4 человек можно в <Link to="/demo/dashboard" className={linkClass}>нашем демо-режиме</Link>.</p>

            <h2 className={h2Class}>5–6 сотрудников: ротация тройками</h2>
            <p className={pClass}>Для непрерывного производства отлично подходит <a href="/grafik-4-4/" className={linkClass}>график 4/4</a> или <a href="/grafik-den-noch-otsypnoy-vyhodnoy/" className={linkClass}>день-ночь-отсыпной-выходной</a>. Пятый сотрудник часто нужен как «запасной» для подмены на время отпусков и больничных.</p>
          </>
        );

      case "tabel-ucheta-rabochego-vremeni-smennyi-grafik":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Для сменных работников табель ведётся по форме Т-13 (или Т-12). Ночные часы отмечаются кодом Н, работа в праздник — РВ, сверхурочные — С. Важно разделять часы одной смены по видам оплаты.</p>
            </div>

            <h2 className={h2Class}>Форма Т-13: как заполнять</h2>
            <p className={pClass}>Табель заполняет табельщик или бухгалтер, обычно за месяц. В отличие от Т-12, где есть только явки/неявки, в Т-13 есть графы для отражения часов по видам (ночные, сверхурочные, праздничные).</p>

            <h2 className={h2Class}>Обозначения в табеле</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Код</th>
                    <th className="p-3 border border-slate-200 font-semibold">Расшифровка</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="p-3 border border-slate-200 font-bold">Я</td><td className="p-3 border border-slate-200">Явка (дневная смена)</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">Н</td><td className="p-3 border border-slate-200">Работа в ночное время (с 22:00 до 06:00)</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">РВ</td><td className="p-3 border border-slate-200">Работа в выходные и нерабочие праздничные дни</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">С</td><td className="p-3 border border-slate-200">Сверхурочная работа</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">ОТ</td><td className="p-3 border border-slate-200">Отпуск</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">Б</td><td className="p-3 border border-slate-200">Больничный</td></tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Как отразить ночную смену</h2>
            <p className={pClass}>Смена 20:00–08:00 разбивается в табеле на две строки: с 20:00 до 22:00 — код «Я» (2 часа), с 22:00 до 06:00 — код «Н» (8 часов), с 06:00 до 08:00 — снова «Я» (2 часа). Итого 4 часа дневных и 8 ночных.</p>

            <h2 className={h2Class}>Частые ошибки</h2>
            <ul className={ulClass}>
              <li>Не разделили ночные и дневные часы в одной смене.</li>
              <li>Забыли отметить праздничные часы кодом РВ.</li>
              <li>Отметили отпуск по факту, а не по приказу.</li>
            </ul>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Табель формируется автоматически из графика и выгружается в Excel</p>
              <Link to="/demo/dashboard" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Попробовать</Link>
            </div>
          </>
        );

      case "kakoi-grafik-smen-vybrat":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Выбор зависит от трёх вещей: нужен ли непрерывный режим, сколько людей в команде и выдержит ли команда ночной цикл. Для непрерывной работы — 2/2 или сутки через трое; для обычного магазина — 5/2 или 6/1.</p>
            </div>

            <h2 className={h2Class}>Большая сравнительная таблица</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Цикл</th>
                    <th className="p-3 border border-slate-200 font-semibold">Смен в мес (12ч)</th>
                    <th className="p-3 border border-slate-200 font-semibold">Непрерывность</th>
                    <th className="p-3 border border-slate-200 font-semibold">Кому</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="p-3 border border-slate-200 font-bold">2/2</td><td className="p-3 border border-slate-200">15</td><td className="p-3 border border-slate-200">Да</td><td className="p-3 border border-slate-200">Кафе, магазины</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">3/3</td><td className="p-3 border border-slate-200">15</td><td className="p-3 border border-slate-200">Да</td><td className="p-3 border border-slate-200">Склады, охрана</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">Сутки через трое</td><td className="p-3 border border-slate-200">7-8</td><td className="p-3 border border-slate-200">Да</td><td className="p-3 border border-slate-200">Медицина, МЧС</td></tr>
                  <tr><td className="p-3 border border-slate-200 font-bold">5/2</td><td className="p-3 border border-slate-200">22 (по 8ч)</td><td className="p-3 border border-slate-200">Нет</td><td className="p-3 border border-slate-200">Офисы, салоны</td></tr>
                </tbody>
              </table>
            </div>

            <h2 className={h2Class}>Разбор каждого цикла</h2>
            <ul className={ulClass}>
              <li><a href="/grafik-2-2/" className={linkClass}>2/2</a> — идеальный баланс для ритейла. 15 смен по 12 часов.</li>
              <li><a href="/grafik-3-3/" className={linkClass}>3/3</a> — дает больше времени на отдых, но требует больше людей.</li>
              <li><a href="/grafik-sutki-cherez-troe/" className={linkClass}>Сутки через трое (1/3)</a> — тяжелый, но позволяет высыпаться.</li>
              <li><a href="/grafik-5-2/" className={linkClass}>5/2</a> — классическая пятидневка, но график не сдвигается.</li>
              <li><a href="/grafik-den-noch-otsypnoy-vyhodnoy/" className={linkClass}>ДНОВ</a> — идеален для круглосуточных производств.</li>
            </ul>

            <h2 className={h2Class}>Как выбрать под свой бизнес</h2>
            <p className={pClass}>Если у вас кофейня — берите 2/2. Если клиника — сутки через трое. Если небольшой магазин с 10 до 20 — 5/2 или 6/1.</p>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Сравните циклы на своих цифрах</p>
              <Link to="/calc" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Открыть калькулятор</Link>
            </div>
          </>
        );

      case "skolko-smen-v-mesyace-pri-grafike-2-2":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> При 2/2 со сменой 12 часов — 15 смен (180 часов). Норма часов по производственному календарю меняется от месяца к месяцу (151–184 ч), поэтому при фиксированном графике половина месяцев даёт переработку — её закрывает суммированный учёт.</p>
            </div>

            <h2 className={h2Class}>Таблица: смены и часы по месяцам 2026</h2>
            <div className="overflow-x-auto mb-8">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="p-3 border border-slate-200 font-semibold">Месяц</th>
                    <th className="p-3 border border-slate-200 font-semibold">Норма (ч)</th>
                    <th className="p-3 border border-slate-200 font-semibold">При 2/2 (12ч)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="p-3 border border-slate-200">Январь</td><td className="p-3 border border-slate-200">136</td><td className="p-3 border border-slate-200 text-rose-600 font-medium">180 (+44)</td></tr>
                  <tr><td className="p-3 border border-slate-200">Февраль</td><td className="p-3 border border-slate-200">151</td><td className="p-3 border border-slate-200 text-rose-600 font-medium">168 (+17)</td></tr>
                  <tr><td className="p-3 border border-slate-200">Март</td><td className="p-3 border border-slate-200">176</td><td className="p-3 border border-slate-200 text-emerald-600 font-medium">180 (+4)</td></tr>
                  <tr><td className="p-3 border border-slate-200">Апрель</td><td className="p-3 border border-slate-200">168</td><td className="p-3 border border-slate-200 text-rose-600 font-medium">180 (+12)</td></tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-400 mb-6">* Нормы часов взяты из производственного календаря РФ. В зависимости от переносов цифры могут незначительно отличаться.</p>

            <h2 className={h2Class}>Почему количество смен не совпадает с нормой</h2>
            <p className={pClass}>Цикл 2/2 «режет» календарь независимо от праздников. В январе много выходных, поэтому норма низкая, а смены идут по циклу — отсюда двойная переработка.</p>

            <h2 className={h2Class}>Что делать с переработкой</h2>
            <p className={pClass}>При суммированном учёте (ст. 104 ТК РФ) переработка в январе компенсируется недоработкой в другом месяце. Оплачивается только годовой излишек.</p>
            <p className={pClass}>Подробнее о том, как это работает, читайте в статье <Link to="/blog/summirovanny-uchet-rabochego-vremeni" className={linkClass}>«Суммированный учёт рабочего времени»</Link>.</p>

            <h2 className={h2Class}>Как считать при смене 24 часа</h2>
            <p className={pClass}>Сутки через сутки: 15 смен = 360 часов. Это заведомо выше нормы, поэтому такой график возможен только с суммированным учётом, либо с переработкой (что влечёт доплаты).</p>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Калькулятор сам посчитает смены на любой месяц 2026–2027</p>
              <Link to="/calc" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Рассчитать</Link>
            </div>
          </>
        );

      case "nochnye-smeny-kak-organizovat":
        return (
          <>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-xl mb-8">
              <p className="text-blue-900 font-medium m-0"><b>Быстрый ответ:</b> Ночные смены оправданы, когда бизнес иначе не закрывает период. Обязательны доплата не менее 20% за ночные часы и ограничения: беременным, несовершеннолетним ночь запрещена, инвалидам и мамам детей до 3 лет нужно согласие.</p>
            </div>

            <h2 className={h2Class}>Кому нельзя работать ночью</h2>
            <p className={pClass}>Согласно ст. 96 ТК РФ, к ночной работе не допускаются беременные женщины и несовершеннолетние. Женщины с детьми до 3 лет, инвалиды и отцы детей-инвалидов могут работать ночью только с письменного согласия и при отсутствии медицинских противопоказаний.</p>

            <h2 className={h2Class}>Как построить ночной график</h2>
            <p className={pClass}>Не ставьте сотрудника в ночь более 2-3 раз подряд. После ночных смен обязательно давайте «отсыпной» день. Отличные схемы для этого: <a href="/grafik-den-noch-otsypnoy-vyhodnoy/" className={linkClass}>День-ночь-отсыпной-выходной</a> или <a href="/grafik-nochnye-2-2/" className={linkClass}>Только ночные 2/2</a>.</p>

            <h2 className={h2Class}>5 правил против выгорания</h2>
            <ul className={ulClass}>
              <li>Соблюдать режим сна (ложиться в одно и то же время даже в выходные).</li>
              <li>Плотно есть перед сменой, но избегать тяжелой пищи.</li>
              <li>Равномерно распределять ночные смены между всеми сотрудниками.</li>
              <li>Давать минимум один полный выходной после серии ночей.</li>
              <li>Следить за переработками (не более 120 часов в год).</li>
            </ul>

            <h2 className={h2Class}>Доплата за ночь: коротко</h2>
            <p className={pClass}>Каждый час работы с 22:00 до 06:00 оплачивается минимум на 20% выше обычной ставки. Как именно считать доплату и примеры мы разобрали в статье <Link to="/blog/oplata-nochnyh-chasov-v-2026" className={linkClass}>«Оплата ночных часов в 2026 году»</Link>.</p>

            <div className="bg-brand-50 p-6 rounded-2xl text-center mb-8">
              <p className="text-brand-900 font-medium mb-3">Составить ночной график с автоподсчётом доплат</p>
              <Link to="/calc" className="inline-block bg-brand-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-brand-700 transition-colors">Открыть калькулятор</Link>
            </div>
          </>
        );

      default:
        return <p className={pClass}>Статья не найдена</p>;
    }
  };

  

  return (
    <div className="min-h-screen bg-white">
      <LandingHeader />
      <main className="max-w-3xl mx-auto px-4 py-12 sm:py-20">
        <Link to="/blog" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-brand-600 mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Все статьи
        </Link>
        
        <article className="max-w-none">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 mb-4 leading-tight">
            {meta?.title || "Статья"}
          </h1>
          <div className="text-sm font-medium text-slate-400 mb-8 pb-8 border-b border-slate-100 flex items-center gap-4">
            {meta?.date ? new Date(meta.date).toLocaleDateString("ru-RU") : ""}
          </div>
          
          <div className="animate-fade-in text-slate-800">
            {renderContent()}
          </div>
        </article>

                <div className="mt-16 mb-8">
          <h3 className="text-2xl font-bold text-slate-900 mb-4">Читайте также</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {blogArticles.filter(a => a.slug !== slug).map((info) => (
              <Link key={info.slug} to={`/blog/${info.slug}`} className="block p-4 border border-slate-200 rounded-xl hover:border-brand-300 hover:shadow-md transition-all bg-white">
                <h4 className="font-semibold text-slate-800 mb-1">{info.title}</h4>
                <p className="text-xs text-slate-500">{info.description}</p>
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-16 p-8 sm:p-10 bg-gradient-to-br from-brand-600 to-brand-700 rounded-3xl text-center shadow-xl shadow-brand-500/20 relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <h3 className="text-2xl font-bold text-white mb-3 relative z-10">Устали считать смены вручную?</h3>
          <p className="text-brand-100 mb-8 text-base sm:text-lg relative z-10">Попробуйте наш сервис — 14 дней Pro-функций бесплатно, без привязки карты.</p>
          <button onClick={() => handleRegisterClick("article_bottom_cta")} className="inline-flex items-center gap-2 bg-white text-brand-700 px-8 py-3.5 rounded-xl font-bold hover:bg-slate-50 shadow-lg transition-all hover:-translate-y-0.5 relative z-10">
            <CheckCircle2 className="w-5 h-5" /> Создать график бесплатно
          </button>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
