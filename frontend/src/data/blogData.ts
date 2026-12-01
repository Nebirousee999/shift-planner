export type Category = "law" | "salary" | "planning" | "calculations";

export const CATEGORIES: { id: Category; title: string }[] = [
  { id: "law", title: "ТК РФ и документы" },
  { id: "salary", title: "Зарплата и доплаты" },
  { id: "planning", title: "Составление графика" },
  { id: "calculations", title: "Выбор и расчёт смен" },
];

export type BlogArticle = {
  slug: string;
  title: string;
  description: string;
  date: string;
  readTime: string;
  related: string[];
  category: Category;
};

export const blogArticles: BlogArticle[] = [
  {
    slug: "kak-izmenit-grafik-raboty-sotrudnikov",
    title: "Как изменить график работы сотрудников: уведомление за месяц",
    description: "Смена графика по ТК РФ: уведомление за месяц, отличие ст. 103 от ст. 74, образец уведомления и что делать, если сотрудник против.",
    date: "2026-11-28",
    readTime: "8 мин",
    related: ["grafik-smennosti-po-tk-rf", "kak-sostavit-grafik-smen-na-mesyac"],
    category: "law"
  },
  {
    slug: "oplata-nochnyh-chasov-v-2026",
    title: "Оплата ночных часов в 2026 году: 20% и постановление №436",
    description: "Как считать доплату за ночные часы по новому Постановлению №436 (вместо №554). Формулы, примеры расчёта и ночная смена в праздник.",
    date: "2026-11-28",
    readTime: "6 мин",
    related: ["nochnye-smeny-kak-organizovat", "rabota-v-praznichnye-dni-pri-smennom-grafike", "grafik-nochnye-2-2", "grafik-den-noch-otsypnoy-vyhodnoy"],
    category: "salary"
  },
  {
    slug: "raschet-zarplaty-pri-smennom-grafike",
    title: "Как рассчитать зарплату при сменном графике: формула и примеры",
    description: "Расчёт часовой ставки из оклада, оплата ночных, праздничных и сверхурочных при сменном графике. Наглядные примеры с числами.",
    date: "2026-11-28",
    readTime: "7 мин",
    related: ["skolko-smen-v-mesyace-pri-grafike-2-2", "sverhurochnye-pri-smennom-grafike-2026"],
    category: "salary"
  },
  {
    slug: "kak-sostavit-grafik-smen-na-mesyac",
    title: "Как составить график смен на месяц: пошаговая инструкция",
    description: "6 шагов для составления графика смен, как учесть норму часов и отпуска, типичные ошибки и современная автоматизация.",
    date: "2026-11-28",
    readTime: "5 мин",
    related: ["grafik-smen-dlya-2-3-4-sotrudnikov", "kakoi-grafik-smen-vybrat", "grafik-smen-v-excel-shablon"],
    category: "planning"
  },
  {
    slug: "sverhurochnye-pri-smennom-grafike-2026",
    title: "Сверхурочные при сменном графике в 2026 году: лимиты и оплата",
    description: "Новые правила с 1 сентября 2026: лимит 120 и 240 часов, оплата с 121-го часа в двойном размере. Как считать при суммированном учёте.",
    date: "2026-11-29",
    readTime: "7 мин",
    related: ["summirovanny-uchet-rabochego-vremeni", "skolko-smen-v-mesyace-pri-grafike-2-2"],
    category: "salary"
  },
  {
    slug: "summirovanny-uchet-rabochego-vremeni",
    title: "Суммированный учёт рабочего времени при сменном графике: ст. 104 ТК РФ",
    description: "Когда вводится суммированный учёт, как выбрать учётный период до года, как считать переработки и недоработки по итогам периода.",
    date: "2026-11-29",
    readTime: "6 мин",
    related: ["sverhurochnye-pri-smennom-grafike-2026", "rabota-v-praznichnye-dni-pri-smennom-grafike"],
    category: "law"
  },
  {
    slug: "rabota-v-praznichnye-dni-pri-smennom-grafike",
    title: "Работа в праздничные дни при сменном графике: оплата по ст. 153 ТК РФ",
    description: "Двойная оплата или отгул, как считать праздник при суммированном учёте, кому нужно согласие. Примеры расчёта.",
    date: "2026-11-29",
    readTime: "6 мин",
    related: ["oplata-nochnyh-chasov-v-2026", "tabel-ucheta-rabochego-vremeni-smennyi-grafik"],
    category: "salary"
  },
  {
    slug: "grafik-smennosti-po-tk-rf",
    title: "График сменности по ТК РФ: статья 103, правила и образец на 2026 год",
    description: "Что такое сменная работа, пять требований ТК РФ к графику сменности, образец, штрафы за нарушение.",
    date: "2026-11-29",
    readTime: "8 мин",
    related: ["kak-izmenit-grafik-raboty-sotrudnikov", "kak-sostavit-grafik-smen-na-mesyac"],
    category: "law"
  },
  {
    slug: "grafik-smen-v-excel-shablon",
    title: "График смен в Excel: шаблон и когда таблицы перестают хватать",
    description: "Бесплатный шаблон графика смен, пошаговая настройка таблицы и честный разбор, при какой численности Excel ломается.",
    date: "2026-11-29",
    readTime: "5 мин",
    related: ["kak-sostavit-grafik-smen-na-mesyac", "grafik-smen-dlya-2-3-4-sotrudnikov"],
    category: "planning"
  },
  {
    slug: "grafik-smen-dlya-2-3-4-sotrudnikov",
    title: "График смен для 2, 3 и 4 сотрудников: примеры и готовые схемы",
    description: "Как раскидать смены на маленькую команду: схемы для 2, 3, 4 и 5–6 сотрудников, таблицы на месяц, когда непрерывный режим невозможен.",
    date: "2026-11-29",
    readTime: "7 мин",
    related: ["kak-sostavit-grafik-smen-na-mesyac", "grafik-2-2"],
    category: "planning"
  },
  {
    slug: "tabel-ucheta-rabochego-vremeni-smennyi-grafik",
    title: "Табель учёта рабочего времени при сменном графике: форма Т-13 и обозначения",
    description: "Как заполнять Т-13 при сменном графике, коды обозначений (Я, Н, РВ, ОТ, Б), как отражать ночную смену, частые ошибки.",
    date: "2026-11-29",
    readTime: "6 мин",
    related: ["kak-sostavit-grafik-smen-na-mesyac", "oplata-nochnyh-chasov-v-2026"],
    category: "law"
  },
  {
    slug: "kakoi-grafik-smen-vybrat",
    title: "Какой график смен выбрать: сравнение 2/2, 3/3, 5/2 и других циклов",
    description: "Сравнение всех популярных графиков смен: смен и часов в месяц, плюсы и минусы, кому какой подходит. Таблица с расчётами.",
    date: "2026-11-29",
    readTime: "9 мин",
    related: ["kak-sostavit-grafik-smen-na-mesyac", "grafik-2-2", "grafik-3-3"],
    category: "calculations"
  },
  {
    slug: "skolko-smen-v-mesyace-pri-grafike-2-2",
    title: "Сколько смен в месяц при графике 2/2: таблица по месяцам 2026 года",
    description: "Сколько смен и часов выходит при графике 2/2, 3/3 и сутки через трое по месяцам 2026 года. Таблица и расчёт переработки.",
    date: "2026-11-29",
    readTime: "5 мин",
    related: ["grafik-2-2", "sverhurochnye-pri-smennom-grafike-2026"],
    category: "calculations"
  },
  {
    slug: "nochnye-smeny-kak-organizovat",
    title: "Ночные смены: кому подходят, как организовать и сохранить команду",
    description: "Кому нельзя работать в ночь по ТК РФ, как чередовать ночные смены, доплата за ночь и 5 правил, чтобы команда не выгорела.",
    date: "2026-11-29",
    readTime: "6 мин",
    related: ["oplata-nochnyh-chasov-v-2026", "grafik-nochnye-2-2", "grafik-den-noch-otsypnoy-vyhodnoy"],
    category: "calculations"
  }
];