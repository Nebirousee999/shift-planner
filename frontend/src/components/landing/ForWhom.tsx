import { Coffee, Scissors, ShoppingBag, Stethoscope } from "lucide-react";

const AUDIENCES = [
  {
    icon: Coffee,
    title: "График для кофейни и кафе",
    desc: "Смены бариста, поваров и официантов без путаницы. Составьте график работы для кофейни на 3–10 человек и публикуйте его сотрудникам на телефоны.",
    link: "/grafik-2-2/",
    linkText: "График 2/2 для кофейни",
  },
  {
    icon: Scissors,
    title: "График для салона красоты",
    desc: "График мастеров и администраторов под запись: клиент записан к Марии — смена стоит у Марии. Администратор видит загрузку на неделю вперёд.",
    link: "/grafik-2-2-3/",
    linkText: "График 2/2/3 для салона",
  },
  {
    icon: ShoppingBag,
    title: "График для магазина",
    desc: "Продавцы и кассиры на нескольких точках. Один график работы сотрудников на все точки, каждому заведующему видна своя часть.",
    link: "/grafik-den-noch-otsypnoy-vyhodnoy/",
    linkText: "День-ночь-отсыпной-выходной",
  },
  {
    icon: Stethoscope,
    title: "График для клиники",
    desc: "Врачи и медсёстры, дежурства и отпуска. Сутки через трое и пересечения дежурств система считает автоматически — по нормам ТК РФ.",
    link: "/grafik-sutki-cherez-troe/",
    linkText: "Сутки через трое (1/3)",
  },
];

export default function ForWhom() {
  return (
    <section className="py-16 sm:py-24 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
        <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-4">
          График смен для кофейни, салона, магазина или клиники
        </h2>
        <p className="text-lg text-slate-500 mb-12 max-w-2xl mx-auto">
          Мы знаем, что малому бизнесу нужны простые инструменты, а не сложные системы.
          Подберите готовый график под свою сферу — и адаптируйте под себя за пару минут.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {AUDIENCES.map((a) => {
            const Icon = a.icon;
            return (
              <div
                key={a.title}
                className="bg-slate-50 rounded-2xl p-6 border border-slate-100 hover:border-brand-200 hover:shadow-md transition-all text-left group"
              >
                <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center mb-4 group-hover:scale-110 group-hover:border-brand-300 transition-all shadow-sm">
                  <Icon className="w-6 h-6 text-brand-600" />
                </div>
                <h3 className="font-bold text-slate-900 mb-2">{a.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed mb-3">{a.desc}</p>
                <a
                  href={a.link}
                  className="text-sm font-medium text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {a.linkText} →
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
