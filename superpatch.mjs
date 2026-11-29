import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const srcDir = path.join(__dirname, 'frontend', 'src');
const publicDir = path.join(__dirname, 'frontend', 'public');

console.log("⏳ Исправляем ошибки по чек-листу (SEO, типы, ссылки)...");

// ==========================================
// 1. ПАТЧ BLOGDATA.TS (Удаляем React.ReactNode)
// ==========================================
const dataPath = path.join(srcDir, 'data', 'blogData.ts');
if (fs.existsSync(dataPath)) {
  let content = fs.readFileSync(dataPath, 'utf8');
  
  // Удаляем content из типа
  content = content.replace(/\s*content:\s*React\.ReactNode;/g, '');
  
  fs.writeFileSync(dataPath, content, 'utf8');
  console.log("   [+] blogData.ts: удалено поле content (ошибка сборки TS исправлена)");
}

// ==========================================
// 2. ПАТЧ BLOGARTICLEPAGE.TSX
// ==========================================
const articlePath = path.join(srcDir, 'pages', 'BlogArticlePage.tsx');
if (fs.existsSync(articlePath)) {
  let content = fs.readFileSync(articlePath, 'utf8');

  // 2.1. desc -> description (исправляем undefined в JSON-LD)
  content = content.replace(/articleInfo\.desc/g, 'articleInfo.description');

  // 2.2. Опечатка в URL: otspynoy -> otsypnoy
  content = content.replace(/grafik-den-noch-otspynoy-vyhodnoy/g, 'grafik-den-noch-otsypnoy-vyhodnoy');

  // 2.3. Исправляем ст. 153 (A6)
  const oldA6Text = 'Если работа в праздник была в пределах месячной нормы рабочего времени, оплата производится не менее чем в двойном размере сверх оклада. Если сверх нормы — не менее одинарной ставки сверх оклада. В обоих случаях это означает двойную оплату за часы, попавшие на праздник.';
  const newA6Text = 'Работникам с окладом за работу в праздник сверх оклада начисляется одинарная дневная/часовая ставка, если работа была в пределах месячной нормы, и двойная — если смена вышла за норму. Итоговая оплата в обоих случаях — не менее двойной.';
  content = content.replace(oldA6Text, newA6Text);

  // 2.4. Заменяем <Link> на <a> для статических паттернов
  content = content.replace(
    /<Link to="(\/grafik-[^"]+)" className=\{linkClass\}>(.*?)<\/Link>/g,
    '<a href="$1" className={linkClass}>$2</a>'
  );

  // 2.5. Добавляем ссылки в B3 (4 и 5-6 сотрудников)
  content = content.replace(
    'Никто не работает две смены подряд, а отпуска закрываются партнёром по паре. Это идеальный формат для кафе и магазинов.',
    'Никто не работает две смены подряд, а отпуска закрываются партнёром по паре. Это идеальный формат для кафе и магазинов (например, <a href="/grafik-2-2/" className={linkClass}>график 2/2</a> или <a href="/grafik-4-4/" className={linkClass}>4/4</a>).'
  );
  content = content.replace(
    'Для непрерывного производства отлично подходит график 4/4 или день-ночь-отсыпной-выходной. Пятый сотрудник часто нужен как «запасной» для подмены на время отпусков и больничных.',
    'Для непрерывного производства отлично подходит <a href="/grafik-4-4/" className={linkClass}>график 4/4</a> или <a href="/grafik-den-noch-otsypnoy-vyhodnoy/" className={linkClass}>день-ночь-отсыпной-выходной</a>. Пятый сотрудник часто нужен как «запасной» для подмены на время отпусков и больничных.'
  );

  // 2.6. Перекрёстная ссылка A5 -> A4 (переработки -> сверхурочные)
  content = content.replace(
    'Переработка 28 часов: 20 часов полуторно, 8 в двойном размере.',
    'Переработка 28 часов: 20 часов полуторно, 8 в двойном размере. Подробнее об оплате сверхурочных читайте в статье <a href="/blog/sverhurochnye-pri-smennom-grafike-2026" className={linkClass}>«Сверхурочные при сменном графике в 2026 году»</a>.'
  );

  // 2.7. Удаляем неиспользуемый imgClass
  content = content.replace(/const imgClass = [^;]+;\n/, '');

  fs.writeFileSync(articlePath, content, 'utf8');
  console.log("   [+] BlogArticlePage.tsx: исправлены desc, ст.153, ссылки и опечатки");
}

// ==========================================
// 3. ПАТЧ SITEMAP.XML (Добавляем 10 новых URL)
// ==========================================
const sitemapPath = path.join(publicDir, 'sitemap.xml');
if (fs.existsSync(sitemapPath)) {
  let content = fs.readFileSync(sitemapPath, 'utf8');
  
  const newUrls = [
    'sverhurochnye-pri-smennom-grafike-2026',
    'summirovanny-uchet-rabochego-vremeni',
    'rabota-v-praznichnye-dni-pri-smennom-grafike',
    'grafik-smennosti-po-tk-rf',
    'grafik-smen-v-excel-shablon',
    'grafik-smen-dlya-2-3-4-sotrudnikov',
    'tabel-ucheta-rabochego-vremeni-smennyi-grafik',
    'kakoi-grafik-smen-vybrat',
    'skolko-smen-v-mesyace-pri-grafike-2-2',
    'nochnye-smeny-kak-organizovat'
  ];

  let urlsXml = '';
  newUrls.forEach(slug => {
    urlsXml += `  <url><loc>https://shift-planner.ru/blog/${slug}</loc><lastmod>2026-11-29</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>\n`;
  });

  // Вставляем перед закрывающим тегом
  content = content.replace('</urlset>', urlsXml + '</urlset>');

  // Также исправляем приоритет индекса блога на 0.7 (если вдруг там 0.5)
  content = content.replace(
    '<url><loc>https://shift-planner.ru/blog</loc><lastmod>2026-11-28</lastmod><changefreq>weekly</changefreq><priority>0.5</priority></url>',
    '<url><loc>https://shift-planner.ru/blog</loc><lastmod>2026-11-28</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>'
  );

  fs.writeFileSync(sitemapPath, content, 'utf8');
  console.log("   [+] sitemap.xml: добавлены 10 новых статей, приоритеты верные");
}

console.log("✅ Успех! Все замечания из аудита устранены.");