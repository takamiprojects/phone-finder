require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const axios = require('axios');

const PORT = process.env.PORT || 3000;
const DIST_DIR = path.join(__dirname, 'dist');
const API_URL = process.env.API_URL || 'http://localhost:4000';                    // عنوان السيرفر كما يراه المتصفح
const API_INTERNAL = process.env.API_INTERNAL_URL || API_URL;                      // عنوانه من داخل الشبكة (للصفحات المولَّدة)
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

// أسعار الصرف يحددها صاحب الموقع: CURRENCIES='{"MAD":9.9,"EUR":0.92}' (كم وحدة لكل 1 دولار)
function currencies() {
  try {
    const o = JSON.parse(process.env.CURRENCIES || '{}');
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[A-Z]{3}$/.test(k) && k !== 'USD' && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
  } catch { return {}; }
}
const CURRENCIES = currencies();

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const template = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
const page = (meta, body = '', title) => {
  let html = template.replace('<!--SEO-->', meta).replace('<!--SEO_BODY-->', body);
  if (title) html = html.replace(/<title>.*?<\/title>/, `<title>${esc(title)}</title>`);
  return html;
};
const DESC = 'اكتب ميزانيتك ورتّب أولوياتك (الأداء، الكاميرا، البطارية، القيمة...) ونعرض لك الهاتف الأنسب مع مصادر البيانات وتقييمات المستخدمين.';
const metaTags = ({ title, desc, url, extra = '' }) => `<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:locale" content="ar_AR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">${extra}`;

const app = express();
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net'],
      styleSrc: ["'self'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'], styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ['https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
      connectSrc: ["'self'", API_URL, 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net', 'https://ep1.adtrafficquality.google'],
      imgSrc: ["'self'", 'data:', 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net'],
      frameSrc: ["'self'", 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net'],
      upgradeInsecureRequests: null
    }
  }
}));

app.get('/config.js', (req, res) => res.type('js').send(`window.API_URL=${JSON.stringify(API_URL)};window.CURRENCIES=${JSON.stringify(CURRENCIES)};`));
app.get('/vendor/axios.min.js', (req, res) => res.sendFile(path.join(path.dirname(require.resolve('axios/package.json')), 'dist/axios.min.js')));
app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`));

app.get('/sitemap.xml', async (req, res) => {
  let phones = [];
  try { phones = (await axios.get(`${API_INTERNAL}/api/phones`, { timeout: 5000 })).data; } catch { /* خريطة بدون هواتف */ }
  const url = (loc, last) => `<url><loc>${esc(SITE_URL + loc)}</loc>${last ? `<lastmod>${new Date(last).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
    [url('/'), url('/about'), url('/privacy'), ...phones.map(p => url('/phone/' + p.id, p.updatedAt))].join('')}</urlset>`);
});

app.get('/', (req, res) => res.type('html').send(page(metaTags({ title: 'هاتفك على مقاسك', desc: DESC, url: SITE_URL + '/' }))));

// صفحة مستقلة لكل هاتف: وسوم ومحتوى مولَّدان في السيرفر ليفهمها محرك البحث، ثم يفتحها التطبيق
app.get('/phone/:id', async (req, res) => {
  const home = () => page(metaTags({ title: 'هاتفك على مقاسك', desc: DESC, url: SITE_URL + '/' }));
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(404).type('html').send(home());
  try {
    const p = (await axios.get(`${API_INTERNAL}/api/phones/${req.params.id}`, { timeout: 4000 })).data;
    const name = `${p.brand} ${p.name}`;
    const specs = [`المعالج: ${p.chip}`, `الرام: ${p.ram}GB`, `التخزين: ${p.storage >= 1024 ? p.storage / 1024 + 'TB' : p.storage + 'GB'}`, `الشاشة: ${p.screen}`, `الكاميرات: ${p.cameras}`, `البطارية: ${p.battery}mAh`, `الشحن: ${p.charging}W`];
    const desc = `${name} (${p.year}): ${p.chip}، رام ${p.ram}GB، بطارية ${p.battery}mAh، شحن ${p.charging}W. المواصفات ومصادر البيانات وتجارب المستخدمين.`;
    const ld = { '@context': 'https://schema.org', '@type': 'Product', name, brand: { '@type': 'Brand', name: p.brand }, description: desc };
    if (p.priceAsOf) ld.offers = { '@type': 'Offer', price: p.price, priceCurrency: 'USD', priceValidUntil: undefined, description: `سعر تقريبي بتاريخ ${p.priceAsOf}` };
    const ldTag = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
    const body = `<div class="sr-only" aria-hidden="true"><h1>${esc(name)}</h1><ul>${specs.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
    res.type('html').send(page(metaTags({ title: `${name} · المواصفات والتقييمات`, desc, url: `${SITE_URL}/phone/${p.id}`, extra: ldTag }), body, `${name} · المواصفات والتقييمات · هاتفك على مقاسك`));
  } catch (e) {
    res.status(e.response && e.response.status === 404 ? 404 : 200).type('html').send(home());
  }
});

app.use(express.static(DIST_DIR, { index: false, extensions: ['html'] }));
app.listen(PORT, () => console.log(`الواجهة على http://localhost:${PORT}`));
