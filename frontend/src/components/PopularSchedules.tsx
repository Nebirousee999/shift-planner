// Внимание: этот файл перезаписывается скриптом superpatch.mjs.
// Если хотите внести правки вручную, удалите этот комментарий.
const POPULAR_SCHEDULES = [
  {
    "label": "График 2/2",
    "href": "/grafik-2-2/"
  },
  {
    "label": "График 3/3",
    "href": "/grafik-3-3/"
  },
  {
    "label": "Сутки через трое (1/3)",
    "href": "/grafik-sutki-cherez-troe/"
  },
  {
    "label": "Сутки через сутки (1/1)",
    "href": "/grafik-sutki-cherez-sutki/"
  },
  {
    "label": "Сутки через двое (1/2)",
    "href": "/grafik-sutki-cherez-dvoe/"
  },
  {
    "label": "График 5/2",
    "href": "/grafik-5-2/"
  },
  {
    "label": "График 4/4",
    "href": "/grafik-4-4/"
  },
  {
    "label": "День-ночь-отсыпной-выходной",
    "href": "/grafik-den-noch-otsypnoy-vyhodnoy/"
  },
  {
    "label": "2 дня / 2 ночи / 2 выходных",
    "href": "/grafik-2-dnya-2-nochi/"
  },
  {
    "label": "Только ночные 2/2",
    "href": "/grafik-nochnye-2-2/"
  },
  {
    "label": "График 2/2/3",
    "href": "/grafik-2-2-3/"
  },
  {
    "label": "График 6/1",
    "href": "/grafik-6-1/"
  },
  {
    "label": "График 5/5",
    "href": "/grafik-5-5/"
  },
  {
    "label": "График 4/2",
    "href": "/grafik-4-2/"
  },
  {
    "label": "График 3/2",
    "href": "/grafik-3-2/"
  },
  {
    "label": "Смены по 12 часов",
    "href": "/grafik-12-chasov/"
  },
  {
    "label": "Ночные смены",
    "href": "/nochnye-smeny/"
  },
  {
    "label": "Графики на 2027 год",
    "href": "/grafik-na-2027/"
  },
  {
    "label": "Норма рабочего времени по месяцам",
    "href": "/norma-rabochego-vremeni/"
  }
];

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
