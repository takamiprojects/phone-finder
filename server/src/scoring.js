// خوارزمية التوصية: مقاييس مطلقة ثابتة (لا تعتمد على الميزانية ولا على بقية الهواتف)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const has = v => typeof v === 'number' && Number.isFinite(v);
const hasEvidence = (p, f) => Array.isArray(p.evidence) && p.evidence.some(e => e.field === f);
const MIN_VOTES = 5; // لا نعرض النسبة ولا نحسبها قبل هذا العدد
// تأييد بايزي: نضيف 10 أصوات افتراضية محايدة (5 تأييد و5 عدم تأييد)، فلا يقفز هاتف بصوتين ويقترب الناتج من النسبة الخام كلما زادت الأصوات.
// وغياب الأصوات = 0.5 تماماً، فلا يُظلم هاتف له تأييد أمام هاتف بلا أصوات (عيب الطرق المحافظة جداً مع الأعداد الصغيرة).
const PRIOR_VOTES = 5;
function trustScore(up, down) { const n = up + down; return n ? (up + PRIOR_VOTES) / (n + 2 * PRIOR_VOTES) : null; }
const SHRINK = 0.7; // التقديرات غير الموثّقة تُقرَّب نحو الحياد (0.5)
const QUALITY = ['cpu', 'camera', 'display', 'storage', 'ram', 'battery', 'charge'];

const arVotes = n => n === 1 ? 'صوت واحد' : n === 2 ? 'صوتان' : n >= 3 && n <= 10 ? `${n} أصوات` : `${n} صوتاً`;
const gb = n => (n >= 1024 ? `${n / 1024}TB` : `${n}GB`);
const CRITERIA = {
  cpu:     { label: 'المعالج',          v: p => p.cpuScore,     t: v => clamp(v / 100),            ev: 'cpu',     est: true, fmt: p => `${p.chip} · درجة ${Math.round(p.cpuScore)}/100` },
  camera:  { label: 'الكاميرا',         v: p => p.cameraScore,  t: v => clamp(v / 100),            ev: 'camera',  est: true, fmt: p => `درجة ${Math.round(p.cameraScore)}/100` },
  display: { label: 'الشاشة',           v: p => p.displayScore, t: v => clamp(v / 100),            ev: 'display', est: true, fmt: p => p.screen.split(' · ').slice(1).join(' · ') },
  storage: { label: 'التخزين',          v: p => p.storage,      t: v => clamp(Math.log2(v / 64) / 4), ev: 'specs', fmt: p => gb(p.storage) },            // 64GB=0 ... 1TB=1
  ram:     { label: 'الرام',            v: p => p.ram,          t: v => clamp((v - 4) / 8),        ev: 'specs',   fmt: p => `${p.ram}GB` },             // 12GB فأكثر = 1
  battery: { label: 'البطارية',         v: p => p.battery,      t: v => clamp((v - 3000) / 4000),  ev: 'specs',   fmt: p => `${p.battery.toLocaleString('en-US')}mAh` },
  charge:  { label: 'سرعة الشحن',       v: p => p.charging,     t: v => clamp(v / 100),            ev: 'specs',   fmt: p => `${p.charging}W` },         // 100W فأكثر = 1
  updates: { label: 'مدة التحديثات',    v: p => p.updateYears,  t: v => clamp(v / 7),              ev: 'specs',   fmt: p => `${p.updateYears} سنوات` },
  weight:  { label: 'خفة الوزن',        v: p => p.weight,       t: v => clamp((240 - v) / 90),     ev: 'specs',   fmt: p => `${p.weight}g` },           // 150g=1 ... 240g=0
  approval: { label: 'تأييد المستخدمين', v: p => (p.votes >= MIN_VOTES ? p.trust : null), t: v => clamp(v), ev: null, fmt: p => `${p.approval}% يوصون به (${arVotes(p.votes)})` },
  value:   { label: 'القيمة مقابل السعر', v: p => valueRaw(p),   t: v => clamp(v / 0.45),           ev: 'price',   fmt: p => `$${p.price}` }
};

function rawScore(p, key) {
  const c = CRITERIA[key];
  const v = c.v(p);
  if (!has(v)) return null;
  if (c.est && (v < 0 || v > 100)) return null;   // درجة خارج المدى = بيانات خاطئة: تُعامل "لا بيانات" بدل أن تُقصّ إلى 100%
  const s = c.t(v);
  return c.est && !hasEvidence(p, c.ev) ? 0.5 + (s - 0.5) * SHRINK : s;
}

// القيمة مقابل السعر = متوسط الجودة العامة ÷ جذر (السعر/100)
function valueRaw(p) {
  const parts = QUALITY.map(k => rawScore(p, k)).filter(s => s !== null);
  if (!parts.length || !has(p.price)) return null;
  return (parts.reduce((a, b) => a + b, 0) / parts.length) / Math.sqrt(p.price / 100);
}

const isVerified = (p, key) => {
  const c = CRITERIA[key];
  if (key === 'approval') return p.votes >= MIN_VOTES;
  return hasEvidence(p, c.ev);
};

function parsePriorities(str) {
  const out = [], seen = new Set();
  for (const part of String(str || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const [k0, w = '3'] = part.split(':');
    const key = k0 === 'rating' ? 'approval' : k0;   // اسم قديم لروابط محفوظة
    const weight = Number(w);
    if (!CRITERIA[key]) throw new Error(`معيار غير معروف: ${key}`);
    if (!Number.isInteger(weight) || weight < 1 || weight > 5) throw new Error('الأهمية رقم من 1 إلى 5');
    if (!seen.has(key)) { seen.add(key); out.push({ key, weight }); }
  }
  if (!out.length) throw new Error('اختر أولوية واحدة على الأقل');
  if (out.length > 8) throw new Error('الحد الأقصى 8 أولويات');
  return out;
}

function recommend(phones, { budget, priorities, verifiedOnly = false, limit = 5 }) {
  const wSum = priorities.reduce((a, p) => a + p.weight, 0);
  const rows = [];
  for (const p of phones) {
    if (!(p.price <= budget)) continue;
    const parts = priorities.map(({ key, weight }) => {
      const s = rawScore(p, key);
      return { key, weight, score: s === null ? 0.5 : s, missing: s === null, verified: isVerified(p, key) };
    });
    if (verifiedOnly && parts.some(x => !x.verified || x.missing)) continue;
    const match = parts.reduce((a, x) => a + x.score * x.weight, 0) / wSum;
    rows.push({ phone: p, match, parts, confidence: parts.filter(x => x.verified && !x.missing).length / parts.length });
  }
  // فرق أقل من 2% يُعدّ تعادلاً، ويفوز الأرخص
  rows.sort((a, b) => Math.round(b.match * 50) - Math.round(a.match * 50) || a.phone.price - b.phone.price);
  return { total: rows.length, results: rows.slice(0, limit) };
}

// فلاتر الشركة ونظام التشغيل (ios = آبل فقط، android = غير آبل)
function applyFilters(phones, { brands = [], os = '' } = {}) {
  const set = new Set(brands.map(b => b.toLowerCase()));
  return phones.filter(p => {
    const apple = String(p.brand).toLowerCase() === 'apple';
    return (!set.size || set.has(String(p.brand).toLowerCase())) && (!os || (os === 'ios') === apple);
  });
}

// فئات السعر وإطارات "القيمة مقابل السعر": الهاتف الأفضل قيمة في فئته فقط ينال إطار فئته
const SEGMENTS = [
  { key: 'bronze',   name: 'برونزي',  max: 150,      label: 'اقتصادية' },
  { key: 'silver',   name: 'فضي',     max: 250,      label: 'فوق الاقتصادية' },
  { key: 'platinum', name: 'بلاتيني', max: 400,      label: 'متوسطة' },
  { key: 'emerald',  name: 'زمردي',   max: 600,      label: 'متوسطة عليا' },
  { key: 'diamond',  name: 'ألماسي',  max: 800,      label: 'فوق المتوسطة' },
  { key: 'ruby',     name: 'ياقوتي',  max: 1100,     label: 'شبه رائدة' },
  { key: 'gold',     name: 'ذهبي',    max: Infinity, label: 'رائدة' }   // الحدود بالدولار، وتعديلها هنا يكفي (الواجهة تقرؤها من /api/tiers)
];
const segmentOf = price => SEGMENTS.find(s => price <= s.max);

// يعيد Map(id -> مفتاح الفئة) لأفضل هاتف قيمةً في كل فئة (وما كان ضمن 2% منه). فئة فيها هاتف واحد لا تُمنح إطاراً لانعدام المقارنة.
function valuePicks(phones) {
  const groups = new Map();
  for (const p of phones) {
    const v = valueRaw(p);
    if (v === null) continue;
    const key = segmentOf(p.price).key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ id: p.id, v });
  }
  const out = new Map();
  for (const [key, arr] of groups) {
    if (arr.length < 2) continue;
    const top = Math.max(...arr.map(x => x.v));
    arr.filter(x => x.v >= top * 0.98).forEach(x => out.set(x.id, key));
  }
  return out;
}

// هل يستحق الانتقال من هاتف (a) إلى هاتف (b)؟  الحكم يعتمد على متوسط التحسّن في معايير الجودة وعدد التحسّنات الكبيرة (20 نقطة فأكثر)
const UPGRADE_KEYS = ['cpu', 'camera', 'display', 'storage', 'ram', 'battery', 'charge', 'updates', 'weight'];
function upgradeReport(a, b) {
  const rows = [];
  for (const key of UPGRADE_KEYS) {
    const from = rawScore(a, key), to = rawScore(b, key);
    if (from === null || to === null) continue;
    rows.push({ key, label: CRITERIA[key].label, from, to, delta: to - from, fromDetail: describe(a, key), toDetail: describe(b, key) });
  }
  const quality = rows.filter(r => QUALITY.includes(r.key));
  const gain = quality.length ? quality.reduce((x, r) => x + r.delta, 0) / quality.length : 0;
  const big = rows.filter(r => r.delta >= 0.2).length;
  const verdict = gain >= 0.18 || big >= 3 ? 'worth' : gain >= 0.08 || big >= 2 ? 'maybe' : 'skip';
  return { verdict, gain: Math.round(gain * 100), bigGains: big, priceDiff: b.price - a.price, rows };
}

function phoneAlternatives(phone, phones, limit = 3) {
  if (!(phone.price > 0)) return [];
  return phones
    .filter(candidate => candidate.id !== phone.id && candidate.price <= phone.price * 1.15)
    .map(candidate => {
      const comparison = upgradeReport(phone, candidate);
      const comparable = comparison.rows.filter(row => QUALITY.includes(row.key)).length;
      if (comparable < 3 || comparison.gain < -18 || (comparison.gain < -5 && comparison.priceDiff >= 0)) return null;
      const rank = comparison.gain - Math.abs(comparison.priceDiff / phone.price) * 20;
      return { phone: candidate, gain: comparison.gain, priceDiff: comparison.priceDiff, rank };
    })
    .filter(Boolean)
    .sort((a, b) => b.rank - a.rank || b.gain - a.gain || a.priceDiff - b.priceDiff)
    .slice(0, limit)
    .map(({ rank, ...item }) => item);
}

// التصفّح والبحث: اسم/شركة (كل كلمة يجب أن تظهر)، فلاتر مواصفات، وترتيب
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
const valueScore = p => { const v = valueRaw(p); return v === null ? null : Math.round(CRITERIA.value.t(v) * 100); };
const SORTS = ['newest', 'value', 'price_asc', 'price_desc', 'approval', 'cpu', 'camera', 'battery'];

function searchPhones(phones, o = {}) {
  const tokens = String(o.q || '').toLowerCase().split(/\s+/).map(norm).filter(Boolean);
  const list = applyFilters(phones, { brands: o.brands || [], os: o.os || '' }).filter(p => {
    const hay = norm(`${p.brand} ${p.name}`);
    return tokens.every(t => hay.includes(t))
      && p.ram >= (o.minRam || 0) && p.storage >= (o.minStorage || 0) && p.battery >= (o.minBattery || 0) && p.charging >= (o.minCharge || 0)
      && (!o.maxPrice || p.price <= o.maxPrice) && (!o.minYear || p.year >= o.minYear);
  }).map(p => ({ ...p, valueScore: valueScore(p) }));
  const nulls = (a, b, f, dir) => { const x = f(a), y = f(b); if (x === null && y === null) return 0; if (x === null) return 1; if (y === null) return -1; return dir * (x - y); };
  const by = {
    newest: (a, b) => b.year - a.year || b.price - a.price,                       // الأحدث بحسب سنة الإصدار، ثم الأعلى سعراً
    value: (a, b) => nulls(a, b, p => p.valueScore, -1) || a.price - b.price,
    price_asc: (a, b) => a.price - b.price,
    price_desc: (a, b) => b.price - a.price,
    approval: (a, b) => nulls(a, b, p => (p.votes >= MIN_VOTES ? p.trust : null), -1) || b.votes - a.votes,
    cpu: (a, b) => nulls(a, b, p => rawScore(p, 'cpu'), -1),
    camera: (a, b) => nulls(a, b, p => rawScore(p, 'camera'), -1),
    battery: (a, b) => b.battery - a.battery
  };
  list.sort((a, b) => (by[o.sort] || by.newest)(a, b) || String(a.name).localeCompare(String(b.name)));
  const offset = Math.max(0, o.offset || 0), limit = Math.min(50, Math.max(1, o.limit || 12));
  return { total: list.length, items: list.slice(offset, offset + limit) };
}

const describe = (p, key) => { const c = CRITERIA[key]; return has(c.v(p)) ? c.fmt(p) : null; };
const CRITERIA_LIST = Object.entries(CRITERIA).map(([key, c]) => ({ key, label: c.label }));

module.exports = { trustScore, MIN_VOTES, searchPhones, SORTS, valueScore, upgradeReport, phoneAlternatives, valuePicks, segmentOf, SEGMENTS, applyFilters, CRITERIA, CRITERIA_LIST, parsePriorities, recommend, rawScore, describe };
