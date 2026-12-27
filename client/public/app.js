let AUTH_TOKEN = ''; try { AUTH_TOKEN = localStorage.getItem('pf_token') || ''; } catch (e) { /* ignore */ }
const api = axios.create({ baseURL: `${window.API_URL}/api`, timeout: 10000 });
const hasAnalyticsConsent = () => { try { return localStorage.getItem('pf_analytics') === 'yes'; } catch (e) { return false; } };
// معرّف عشوائي للجهاز يُحفظ في المتصفح (لتصويت واحد لكل جهاز). السيرفر لا يخزّن إلا بصمة مشفّرة منه.
const DEVICE = (() => {
  const make = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  try { let t = localStorage.getItem('pf_device'); if (!/^[a-f0-9]{32}$/.test(t || '')) { t = make(); localStorage.setItem('pf_device', t); } return t; } catch (e) { return make(); }
})();
api.interceptors.request.use(c => {
  c.headers = c.headers || {};
  const analyticsRequest = String(c.url || '').startsWith('/analytics/');
  if (c.method !== 'get' && !analyticsRequest) c.headers['X-Device'] = DEVICE;
  if (hasAnalyticsConsent()) c.headers['X-Analytics-Consent'] = '1';
  if (AUTH_TOKEN && !analyticsRequest) c.headers.Authorization = `Bearer ${AUTH_TOKEN}`;
  return c;
});
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RATES = Object.assign({ USD: 1 }, window.CURRENCIES || {});
const money = n => { const r = RATES[S.cur] || 1; return S.cur === 'USD' ? '$' + Number(n).toLocaleString('en-US') : Math.round(n * r).toLocaleString('en-US') + ' ' + S.cur; };
const HOME_TITLE = document.title;
const phoneId = () => (location.pathname.match(/^\/phone\/([a-f0-9]{24})$/i) || [])[1];
const DEFAULT_TIERS = [
  { key: 'bronze', name: 'برونزي', label: 'اقتصادية', max: 150 },
  { key: 'silver', name: 'فضي', label: 'فوق الاقتصادية', max: 250 },
  { key: 'platinum', name: 'بلاتيني', label: 'متوسطة', max: 400 },
  { key: 'emerald', name: 'زمردي', label: 'متوسطة عليا', max: 600 },
  { key: 'diamond', name: 'ألماسي', label: 'فوق المتوسطة', max: 800 },
  { key: 'ruby', name: 'ياقوتي', label: 'شبه رائدة', max: 1100 },
  { key: 'gold', name: 'ذهبي', label: 'رائدة', max: null }
];
let TIER_LIST = DEFAULT_TIERS;   // تُحدّث من /api/tiers عند توفره
let TIERS = Object.fromEntries(DEFAULT_TIERS.map(t => [t.key, t.name]));
const tierRanges = () => TIER_LIST.map(t => `${t.name} ${t.max ? 'حتى ' + t.max : 'للرائدة فوق ذلك'}`).join('، ');
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const hasTier = p => own(TIERS, p.valueTier);
const EMB = {
  bronze: '<circle cx="12" cy="9" r="6"/><path d="M8 14l-2 8 6-3 6 3-2-8z"/>',
  silver: '<circle cx="12" cy="9" r="6"/><path d="M8 14l-2 8 6-3 6 3-2-8z"/>',
  platinum: '<path d="M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.8l-6.2 3.4 1.4-7L2 9.4l7-.9z"/>',
  emerald: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/>',
  diamond: '<path d="M6 3h12l4 6-10 12L2 9z"/>',
  ruby: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9" r="2.4" fill="#fff" opacity=".45"/>',
  gold: '<path d="M3 17h18l1-10-5 4-5-7-5 7-5-4z"/><rect x="3" y="18.5" width="18" height="3" rx="1.2"/>'
};
const emblem = (k, cls = 'emb') => own(EMB, k) ? `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${EMB[k]}</svg>` : '';
const tierCls = p => hasTier(p) ? ` tier tier-${p.valueTier}` : '';
const tierWm = p => hasTier(p) ? '<span class="pat" aria-hidden="true"></span>' : '';   // نقشة الرتبة الباهتة خلف البطاقة
const tierBadge = (p, full) => hasTier(p) ? `<span class="tierbadge tier-${p.valueTier}">${emblem(p.valueTier)}${full ? `أفضل قيمة مقابل السعر في الفئة ${esc(p.segment || '')}` : 'أفضل قيمة'} · ${esc(TIERS[p.valueTier])}</span>` : '';
const tierRibbon = p => hasTier(p) ? `<div class="tier-ribbon">${emblem(p.valueTier)}<span>أفضل قيمة مقابل السعر في الفئة ${esc(p.segment || '')}</span><span class="nm">${esc(TIERS[p.valueTier])}</span></div>` : '';
const tile = p => hasTier(p) ? `<div class="tile tier-tile tier-${p.valueTier}">${emblem(p.valueTier, '')}</div>` : `<div class="tile">${p.b0}</div>`;
const errMsg = e => {
  const d = e.response && e.response.data;
  if (d && d.details && d.details.length) return d.details.map(x => `${x.field}: ${x.message}`).join('\n');
  return (d && d.error) || 'تعذّر الاتصال بالسيرفر';
};

// كل النصوص القادمة من السيرفر تُهرَّب هنا قبل إدخالها في الصفحة
const norm = d => ({
  ...d, b0: esc((d.brand || '?')[0]), brand: esc(d.brand), name: esc(d.name), chip: esc(d.chip), screen: esc(d.screen), cameras: esc(d.cameras),
  evidence: (d.evidence || []).map(e => ({ field: e.field, label: esc(e.label), asOf: esc(e.asOf), url: /^https?:\/\//.test(e.url || '') ? esc(e.url) : '' }))
});

let CRIT = [{ key: 'cpu', label: 'المعالج' }, { key: 'camera', label: 'الكاميرا' }, { key: 'battery', label: 'البطارية' }, { key: 'approval', label: 'تأييد المستخدمين' }];
const COLORS = { cpu: '#4a7bd0', camera: '#e0605a', display: '#2aa7c9', battery: '#62b86a', charge: '#e8913a', storage: '#d4a72c', ram: '#a45fd1', updates: '#6a6fd8', weight: '#7b8794', approval: '#d6609a', value: '#1f9d8f' };
const col = k => COLORS[k] || 'var(--acc)';
const labelOf = k => (CRIT.find(c => c.key === k) || {}).label || k;
const S = { budget: 500, picks: [], mode: 'prio', verified: false, brands: [], os: '', cur: 'USD', q: '', sort: 'newest', min: { ram: 0, storage: 0, battery: 0, charge: 0 }, maxPrice: 0 };
let BRANDS = [];
let seq = 0, timer = null, added = null;
const CMP = [], KNOWN = new Map();
let AUTH_USER = '';
let FAVORITES = new Set();
let FAVORITE_PHONES = [];
const ANALYTICS_SEEN = new Set();

const PROFILES = {
  games: ['ألعاب', [['cpu', 5], ['display', 4], ['ram', 3], ['battery', 3], ['charge', 2]]],
  photo: ['تصوير', [['camera', 5], ['display', 3], ['storage', 3], ['cpu', 2]]],
  battery: ['بطارية تدوم', [['battery', 5], ['charge', 3], ['updates', 2]]],
  value: ['اقتصادي', [['value', 5], ['battery', 3], ['camera', 2]]],
  balanced: ['متوازن', [['cpu', 3], ['camera', 3], ['battery', 3], ['display', 2], ['updates', 2]]]
};
const profiles = () => { $('#profiles').innerHTML = Object.entries(PROFILES).map(([k, [l]]) => `<button class="chip" data-profile="${k}">${l}</button>`).join(''); };

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 2600); }

function analyticsConsentPanel() {
  let panel = $('#analyticsConsent');
  if (panel) return panel;
  panel = document.createElement('section');
  panel.id = 'analyticsConsent';
  panel.className = 'analytics-consent card';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'اختيار الإحصاءات');
  panel.innerHTML = `<div class="analytics-copy"><b>إحصاءات اختيارية</b><p class="hint">نجمع أعداداً مجمّعة لتحسين الترشيحات فقط بعد موافقتك. لا نرسل نص البحث إلى نظام الإحصاءات. <a href="/privacy" class="underline">التفاصيل</a></p></div>
    <div class="flex gap-2"><button class="btn btn-ghost btn-sm" data-analytics-deny>رفض</button><button class="btn btn-sm" data-analytics-allow>موافقة</button></div>`;
  document.body.append(panel);
  return panel;
}
function showAnalyticsConsent(force = false) {
  let choice = '';
  try { choice = localStorage.getItem('pf_analytics') || ''; } catch (e) { /* storage unavailable: keep analytics disabled */ }
  analyticsConsentPanel().classList.toggle('hidden', !force && (choice === 'yes' || choice === 'no'));
}
function setAnalyticsConsent(allowed) {
  try { localStorage.setItem('pf_analytics', allowed ? 'yes' : 'no'); }
  catch (e) { return toast('تعذّر حفظ خيار الخصوصية في هذا المتصفح.'); }
  showAnalyticsConsent();
  if (allowed) results();
}
function trackAnalytics(type, phoneIds = [], priorities = []) {
  if (!hasAnalyticsConsent()) return;
  const budgetBand = S.budget < 150 ? 'under_150' : S.budget < 300 ? '150_300' : S.budget < 600 ? '300_600' : S.budget <= 1000 ? '600_1000' : 'over_1000';
  const event = {
    type,
    phoneIds: [...new Set(phoneIds)].slice(0, 12),
    ...(type === 'recommendation' ? {
      priorities: priorities.map(({ k, w }) => ({ key: k, weight: w })),
      budgetBand,
      os: S.os || 'all',
      brands: S.brands.slice(0, 20),
      verifiedOnly: S.verified || S.mode === 'rate'
    } : {})
  };
  const signature = JSON.stringify(event);
  if (ANALYTICS_SEEN.has(signature)) return;
  ANALYTICS_SEEN.add(signature);
  api.post('/analytics/events', event).catch(error => console.warn('تعذّر إرسال إحصائية مجهولة:', error));
}

/* الحالة تُحفظ في الرابط (للمشاركة) وفي المتصفح (للعودة) */
const encodeState = () => { const u = new URLSearchParams({ b: S.budget, m: S.mode }); if (S.picks.length) u.set('p', S.picks.map(p => `${p.k}:${p.w}`).join(',')); if (S.verified) u.set('v', '1'); if (S.brands.length) u.set('br', S.brands.join(',')); if (S.os) u.set('os', S.os); if (S.cur !== 'USD') u.set('c', S.cur);
  if (S.q) u.set('q', S.q); if (S.sort !== 'newest') u.set('s', S.sort);
  [['rm', 'ram'], ['st', 'storage'], ['bt', 'battery'], ['ch', 'charge']].forEach(([a, k]) => { if (S.min[k]) u.set(a, S.min[k]); });
  if (S.maxPrice) u.set('mp', S.maxPrice);
  return u.toString(); };
function applyState(str) {
  const u = new URLSearchParams(str), b = parseFloat(u.get('b'));
  if (b > 0 && b <= 10000) S.budget = b;
  S.mode = ['rate', 'browse'].includes(u.get('m')) ? u.get('m') : 'prio';
  S.q = (u.get('q') || '').slice(0, 60);
  const s0 = u.get('s') === 'rating' ? 'approval' : u.get('s');   // رابط قديم
  S.sort = ['newest', 'value', 'price_asc', 'price_desc', 'approval', 'cpu', 'camera', 'battery'].includes(s0) ? s0 : 'newest';
  const okv = (v, list) => list.includes(Number(v)) ? Number(v) : 0;
  S.min = { ram: okv(u.get('rm'), [6, 8, 12]), storage: okv(u.get('st'), [128, 256, 512]), battery: okv(u.get('bt'), [4500, 5000, 6000]), charge: okv(u.get('ch'), [30, 65, 100]) };
  S.maxPrice = Math.min(100000, Math.max(0, parseFloat(u.get('mp')) || 0));
  S.verified = u.get('v') === '1';
  S.brands = (u.get('br') || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
  S.os = ['ios', 'android'].includes(u.get('os')) ? u.get('os') : '';
  S.cur = RATES[u.get('c')] ? u.get('c') : 'USD';
  S.picks = [];
  for (const part of (u.get('p') || '').split(',')) {
    const [k, w] = part.split(':'), n = Number(w);
    if (CRIT.some(c => c.key === k) && Number.isInteger(n) && n >= 1 && n <= 5 && !S.picks.some(p => p.k === k) && S.picks.length < 8) S.picks.push({ k, w: n });
  }
}
function saveState() {
  const q = encodeState();
  try { history.replaceState(null, '', '#' + q); } catch (e) { /* ignore */ }
  try { localStorage.setItem('pf_state', q); } catch (e) { /* ignore */ }
}
const syncBudget = () => { $('#budget').value = Math.round(S.budget * (RATES[S.cur] || 1)); };
function syncControls() {
  syncBudget(); $('#verified').checked = S.verified;
  $('#cur').value = S.cur; $('#curSym').textContent = S.cur === 'USD' ? '$' : S.cur;
  $('#budget').style.paddingInlineStart = S.cur === 'USD' ? '34px' : '56px';
  $('#curHint').textContent = S.cur === 'USD' ? 'بالدولار الأمريكي' : 'بالعملة المحلية (تحويل تقريبي من الدولار)';
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  document.querySelectorAll('[data-os]').forEach(b => b.setAttribute('aria-pressed', b.dataset.os === S.os));
  $('#brands').innerHTML = BRANDS.map(b => `<button class="chip" data-brand="${esc(b)}" aria-pressed="${S.brands.includes(b)}">${esc(b)}</button>`).join('');
  $('#prio').style.display = S.mode === 'prio' ? '' : 'none';
  $('#budgetCard').style.display = S.mode === 'browse' ? 'none' : '';
  $('#browse').style.display = S.mode === 'browse' ? '' : 'none';
  $('#q').value = S.q; $('#sort').value = S.sort; $('#fPrice').value = S.maxPrice || '';
  MINS.forEach(([id, k]) => { $('#' + id).value = S.min[k]; });
  const bb = $('#bBrands'); if (bb) bb.innerHTML = $('#brands').innerHTML;
}
async function share() {
  const url = location.href;
  try {
    if (navigator.share) { await navigator.share({ title: document.title, url }); return; }
    await navigator.clipboard.writeText(url); toast('تم نسخ الرابط');
  } catch (e) { if (e.name !== 'AbortError') toast(url); }
}

/* الميزانية */
const PRESETS = [100, 150, 200, 250, 300, 400, 500, 700, 1000, 1500];
const chips = () => { $('#chips').innerHTML = PRESETS.map(v => `<button class="chip" data-b="${v}" aria-pressed="${v === S.budget}"><span class="ltr">${money(v)}</span></button>`).join(''); };

/* الأولويات: لكل أولوية أهمية من 1 إلى 5 يحددها المستخدم */
const sorted = () => S.picks.map((p, i) => ({ ...p, i })).sort((a, b) => b.w - a.w || a.i - b.i);
function picks() {
  const l = sorted();
  $('#stack').innerHTML = l.length ? l.map(({ k, w }) => `
  <div class="card flex items-center gap-2.5 p-2.5 ${k === added ? 'fade' : ''}" style="--c:${col(k)}">
    <span class="dot ms-1"></span><span class="flex-1 font-medium">${esc(labelOf(k))}</span>
    <button class="ib" data-a="dec" data-k="${k}" aria-label="تقليل أهمية ${esc(labelOf(k))}" ${w <= 1 ? 'disabled' : ''}>−</button>
    <span class="dots" role="img" aria-label="الأهمية ${w} من 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= w ? 'on' : ''}"></i>`).join('')}</span>
    <button class="ib" data-a="inc" data-k="${k}" aria-label="زيادة أهمية ${esc(labelOf(k))}" ${w >= 5 ? 'disabled' : ''}>+</button>
    <button class="ib" data-a="rm" data-k="${k}" aria-label="إزالة ${esc(labelOf(k))}">✕</button></div>`).join('')
    : `<div class="hint text-center p-4" style="border:1.5px dashed var(--dash);border-radius:var(--r-sm)">اختر من الأسفل أول ما يهمّك في الهاتف</div>`;
  const rest = CRIT.filter(c => !S.picks.some(p => p.k === c.key));
  $('#availWrap').style.display = rest.length ? '' : 'none';
  $('#avail').innerHTML = rest.map(c => `<button class="chip" data-a="add" data-k="${c.key}"><span class="dot" style="--c:${col(c.key)}"></span>${esc(c.label)}</button>`).join('');
  added = null;
}

/* النتائج: الحساب كله في السيرفر (مقاييس مطلقة، أوزان من المستخدم) */
const empty = t => `<div class="card p-6 text-center mute">${t}</div>`;
const conf = c => c === 1 ? ['بيانات موثّقة', 'ok'] : c === 0 ? ['بيانات تقديرية', 'warn'] : ['موثّقة جزئياً', 'warn'];

function vsTop(t, r) {
  const out = [], save = t.phone.price - r.phone.price;
  if (save > 0) out.push(`أرخص بـ ${money(save)}`); else if (save < 0) out.push(`أغلى بـ ${money(-save)}`);
  const d = r.parts.map((x, i) => ({ l: x.label, d: Math.round((x.score - t.parts[i].score) * 100), ok: !x.missing && !t.parts[i].missing })).filter(x => x.ok);
  const worst = d.filter(x => x.d < 0).sort((a, b) => a.d - b.d)[0], best = d.filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0];
  if (worst) out.push(`أضعف بـ ${-worst.d}% في ${esc(worst.l)}`);
  if (best) out.push(`أقوى بـ ${best.d}% في ${esc(best.l)}`);
  return out.length ? 'مقارنة بالأول: ' + out.join(' · ') : '';
}
const cmpChip = id => `<button class="chip" data-cmp="${id}" aria-pressed="${CMP.includes(id)}">قارن</button>`;
const favoriteButton = id => `<button class="ib fav-btn" data-favorite="${esc(id)}" aria-label="${FAVORITES.has(id) ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}" aria-pressed="${FAVORITES.has(id)}">${FAVORITES.has(id) ? '♥' : '♡'}</button>`;
const small = (r, i) => { const p = r.phone;
  return `<div class="card row fade${tierCls(p)}">
  <button class="flex items-center gap-3 flex-1 min-w-0 text-start" data-open="${p.id}">
    <span class="num">${i}</span>${tile(p)}
    <span class="flex-1 min-w-0 block"><span class="font-medium truncate block"><bdi>${p.name}</bdi></span>
    <span class="hint block"><span class="ltr">${money(p.price)}</span> · ${S.mode === 'rate' ? approvalText(p) : p.chip}</span>${p.valueTier ? `<span class="block mt-1">${tierBadge(p)}</span>` : ''}${r.vs ? `<span class="hint block mt-1">${r.vs}</span>` : ''}</span>
    <span class="font-bold" style="color:var(--acc)">${r.match}%</span></button>
  ${cmpChip(p.id)}${favoriteButton(p.id)}${tierWm(p)}</div>`; };

function prioritiesParam() {
  return (S.mode === 'rate' ? [{ k: 'approval', w: 5 }] : S.picks).map(p => `${p.k}:${p.w}`).join(',');
}

function results() { saveState(); clearTimeout(timer); timer = setTimeout(S.mode === 'browse' ? fetchBrowse : fetchResults, 250); }
async function fetchResults() {
  const box = $('#results'), id = ++seq;
  if (!(S.budget > 0)) return void (box.innerHTML = empty('اكتب ميزانيتك بالدولار لتظهر النتائج.'));
  if (S.mode === 'prio' && !S.picks.length) return void (box.innerHTML = empty('اختر أولوية واحدة على الأقل لتظهر لك النتائج.'));
  let data;
  try { data = (await api.get('/recommend', { params: { budget: S.budget, priorities: prioritiesParam(), verified: (S.verified || S.mode === 'rate') ? 1 : 0, brands: S.brands.join(',') || undefined, os: S.os || undefined, limit: 5 } })).data; }
  catch (e) {
    if (id !== seq) return;
    return void (box.innerHTML = `<div class="card p-6 text-center">${esc(errMsg(e))}<br><button class="btn btn-ghost btn-sm mt-3" data-retry>إعادة المحاولة</button></div>`);
  }
  if (id !== seq) return; // وصل رد أقدم من آخر طلب
  const selectedPriorities = S.mode === 'rate' ? [{ k: 'approval', w: 5 }] : S.picks;
  trackAnalytics('recommendation', data.results.map(r => r.phone.id), selectedPriorities);
  if (!data.results.length) return void (box.innerHTML = empty(S.mode === 'rate' ? 'لا توجد هواتف ضمن ميزانيتك حصلت على 5 أصوات تأييد بعد. افتح أي هاتف وصوّت، أو ارفع ميزانيتك.' : S.verified ? 'لا توجد هواتف موثّقة بهذه الأولويات ضمن ميزانيتك. جرّب إلغاء "الموثّقة فقط".' : 'لا توجد هواتف بهذه الميزانية.'));

  const rs = data.results.map(r => ({ ...r, phone: norm(r.phone) })); rs.forEach(r => KNOWN.set(r.phone.id, r.phone)); const t = rs[0]; rs.slice(1).forEach(r => { r.vs = vsTop(t, r); }); const p = t.phone, [ct, cc] = conf(t.confidence);
  const bars = t.parts.map(x => `<div style="--c:${col(x.key)}">
   <div class="flex justify-between gap-3 mb-1.5 text-[15px]"><span class="font-medium inline-flex items-center gap-2"><span class="dot"></span>${esc(x.label)} <span class="hint">· أهمية ${x.weight}</span></span>
   <span class="hint">${x.missing ? 'لا بيانات' : esc(x.detail)}${x.verified ? '' : ' · تقدير'}</span></div>
   <div class="meter"><i data-w="${Math.max(3, Math.round(x.score * 100))}"></i></div></div>`).join('');
  box.innerHTML = `<div class="flex justify-end gap-2 flex-wrap"><button class="btn btn-ghost btn-sm" data-wa>واتساب</button><button class="btn btn-ghost btn-sm" data-tg>تيليجرام</button><button class="btn btn-ghost btn-sm" data-share>نسخ / مشاركة</button></div>
  <article class="card p-5 fade${tierCls(p)}">${tierRibbon(p)}${tierWm(p)}
    <div class="flex items-center gap-3">${tile(p)}
      <div class="flex-1 min-w-0"><span class="tag">الأنسب لك</span> <span class="tag ${cc}">${ct}</span>
        <h2 class="h2 mt-1"><bdi>${p.name}</bdi></h2>
        <div class="hint"><span class="ltr">${money(p.price)}</span> · ${approvalText(p)}</div></div>
      <div class="text-center"><div class="text-3xl font-bold leading-none" style="color:var(--acc)">${t.match}%</div><div class="hint mt-1">توافق</div></div>
    </div>
    <div class="space-y-4 mt-5">${bars}</div>
    <div class="flex gap-2 mt-6"><button data-open="${p.id}" class="btn flex-1">المواصفات والمصادر والتعليقات</button>${cmpChip(p.id)}${favoriteButton(p.id)}</div>
    <button class="btn btn-ghost w-full mt-2" data-upgrade="${p.id}">هل يستحق الترقية من هاتفي الحالي؟</button>
  </article>` +
  (rs.length > 1 ? `<h2 class="h2 px-1 pt-2">بدائل قريبة من أولوياتك</h2>` + rs.slice(1).map((r, i) => small(r, i + 2)).join('') : '') +
  `<details class="card p-4 how"><summary>كيف يُحسب التوافق؟</summary>
    <p class="hint leading-7">كل مواصفة تُحوَّل إلى درجة من 0 إلى 100% على مقياس ثابت لا يتغير بتغيّر الميزانية أو بقية الهواتف (مثلاً البطارية من 3000 إلى 7000mAh، والرام حتى 12GB). النسبة هي متوسط درجات أولوياتك مرجَّحاً بالأهمية التي اخترتها. الهواتف المتقاربة (فرق أقل من 2%) يتقدّم فيها الأرخص. الدرجات التقديرية غير الموثّقة تُقرَّب نحو الوسط، والمواصفة المفقودة تأخذ درجة وسطى وتُعلَّم "لا بيانات".</p>
    <p class="hint leading-7 mt-3">الإطار الملوّن يعني أن الهاتف <b>الأفضل قيمةً مقابل سعره ضمن فئته السعرية</b> (بالدولار: ${tierRanges()}). الهاتف العادي بلا إطار مهما غلا سعره، والرائد يناله فقط إذا كان الأفضل قيمة بين الرائدات. الحكم مبني على بيانات معظمها تقديرية حالياً.</p>
    <div class="flex flex-wrap gap-2 mt-3">${TIER_LIST.map(t => `<span class="tierbadge tier-${esc(t.key)}">◆ ${esc(t.name)}</span>`).join('')}</div></details>
  <p class="hint text-center">${data.total} هاتفاً ضمن ميزانيتك${S.verified ? ' بعد استبعاد غير الموثّق' : ''}.</p>`;
  requestAnimationFrame(() => requestAnimationFrame(() => box.querySelectorAll('.meter i').forEach(e => e.style.width = e.dataset.w + '%')));
}

/* نافذة الهاتف */
const sheet = html => { $('#sb').innerHTML = html; $('#sheet').classList.remove('hidden'); document.body.style.overflow = 'hidden'; $('#sb').scrollTop = 0; };
const hideSheet = () => { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; document.title = HOME_TITLE; };
const close = () => { hideSheet(); if (phoneId()) history.pushState(null, '', '/#' + encodeState()); };
window.addEventListener('popstate', () => { const id = phoneId(); if (id) open(id, { noPush: true }); else hideSheet(); });
const head = t => `<div class="sticky top-0 flex items-center justify-between px-4 py-3" style="background:var(--bg)"><h2 class="h2">${t}</h2><button class="ib" data-close aria-label="إغلاق">✕</button></div>`;
function syncAccountButton() {
  const b = $('[data-account]');
  if (b) {
    b.setAttribute('aria-label', AUTH_USER ? `الحساب: ${AUTH_USER}` : 'تسجيل الدخول أو إنشاء حساب');
    b.title = AUTH_USER ? `الحساب: ${AUTH_USER}` : 'تسجيل الدخول أو إنشاء حساب';
  }
}
function updateFavoriteButtons() {
  document.querySelectorAll('[data-favorite]').forEach(b => {
    const saved = FAVORITES.has(b.dataset.favorite);
    b.setAttribute('aria-pressed', String(saved));
    b.setAttribute('aria-label', saved ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
    b.textContent = saved ? '♥' : '♡';
  });
}
function clearAccount() {
  AUTH_TOKEN = '';
  AUTH_USER = '';
  FAVORITES.clear();
  FAVORITE_PHONES = [];
  try { localStorage.removeItem('pf_token'); } catch (e) { /* ignore */ }
  syncAccountButton();
  updateFavoriteButtons();
}
async function loadAccount() {
  if (!AUTH_TOKEN) { syncAccountButton(); return; }
  try {
    const { data } = await api.get('/account/favorites');
    AUTH_USER = data.username;
    FAVORITE_PHONES = data.favorites.map(norm);
    FAVORITES = new Set(FAVORITE_PHONES.map(p => p.id));
    FAVORITE_PHONES.forEach(p => KNOWN.set(p.id, p));
    syncAccountButton();
    updateFavoriteButtons();
  } catch (e) {
    if (e.response && e.response.status === 401) { clearAccount(); return; }
    throw e;
  }
}
function accountSheet(mode = 'login', notice = '') {
  if (AUTH_USER) {
    sheet(head('حسابي') + `<div class="px-4 pb-8 space-y-4">
      <p>أهلاً <bdi>${esc(AUTH_USER)}</bdi></p>
      <button class="btn btn-ghost w-full" data-favorites-open>هواتفي المفضلة (${FAVORITES.size})</button>
      <button class="btn btn-ghost w-full" data-logout>تسجيل الخروج</button>
    </div>`);
    return;
  }
  const registering = mode === 'register';
  sheet(head(registering ? 'إنشاء حساب' : 'تسجيل الدخول') + `<form id="accountForm" data-mode="${registering ? 'register' : 'login'}" class="px-4 pb-8 space-y-4">
    ${notice ? `<p class="tag warn">${esc(notice)}</p>` : ''}
    <div><label class="lb" for="accountUsername">اسم المستخدم</label><input id="accountUsername" class="field" type="text" dir="ltr" autocomplete="username" minlength="3" maxlength="24" pattern="[A-Za-z0-9_]+" required></div>
    <div><label class="lb" for="accountPassword">كلمة المرور</label><input id="accountPassword" class="field" type="password" dir="ltr" autocomplete="${registering ? 'new-password' : 'current-password'}" minlength="8" maxlength="64" required></div>
    ${registering ? '<p class="hint">اسم المستخدم: 3 إلى 24 حرفاً إنجليزياً أو رقماً أو _. كلمة المرور 8 أحرف على الأقل. لا تتوفر استعادة كلمة المرور.</p>' : ''}
    <p id="accountError" class="hint" role="alert" style="color:var(--bad);white-space:pre-line"></p>
    <button class="btn w-full" type="submit">${registering ? 'إنشاء الحساب' : 'دخول'}</button>
    <button class="btn btn-ghost w-full" type="button" data-auth-mode="${registering ? 'login' : 'register'}">${registering ? 'لديك حساب؟ سجّل الدخول' : 'مستخدم جديد؟ أنشئ حساباً'}</button>
  </form>`);
}
function favoriteRow(p) {
  return `<div class="card row">
    <button class="flex items-center gap-3 flex-1 min-w-0 text-start" data-open="${p.id}">
      ${tile(p)}<span class="flex-1 min-w-0"><span class="font-medium block truncate"><bdi>${p.name}</bdi></span>
      <span class="hint block"><span class="ltr">${money(p.price)}</span> · ${p.chip}</span></span>
    </button>${favoriteButton(p.id)}
  </div>`;
}
function renderFavorites() {
  const list = $('#favoriteList');
  if (list) list.innerHTML = FAVORITE_PHONES.length
    ? FAVORITE_PHONES.map(favoriteRow).join('')
    : '<p class="hint text-center p-6">لم تحفظ هواتف بعد. استخدم رمز القلب بجانب أي هاتف لإضافته.</p>';
}
function showFavorites() {
  if (!AUTH_USER) return accountSheet('login', 'سجّل الدخول أولاً لعرض مفضلتك.');
  sheet(head('هواتفي المفضلة') + '<div id="favoriteList" class="px-4 pb-8 space-y-3"></div>');
  renderFavorites();
}
async function toggleFavorite(id) {
  if (!AUTH_USER || !AUTH_TOKEN) return accountSheet('login', 'سجّل الدخول أولاً لحفظ الهواتف في مفضلتك.');
  const saved = FAVORITES.has(id);
  try {
    if (saved) {
      await api.delete(`/account/favorites/${encodeURIComponent(id)}`);
      FAVORITES.delete(id);
      FAVORITE_PHONES = FAVORITE_PHONES.filter(p => p.id !== id);
    } else {
      await api.put(`/account/favorites/${encodeURIComponent(id)}`);
      FAVORITES.add(id);
      const p = KNOWN.get(id);
      if (p) FAVORITE_PHONES.unshift(p);
      else await loadAccount();
    }
    updateFavoriteButtons();
    renderFavorites();
  } catch (e) {
    if (e.response && e.response.status === 401) {
      clearAccount();
      return accountSheet('login', 'انتهت جلسة الدخول. سجّل الدخول مجدداً.');
    }
    toast(errMsg(e));
  }
}
const buyHtml = links => {
  const l = (links || []).filter(b => /^https?:\/\//.test(b.url)); if (!l.length) return '';
  return `<section class="card p-4 space-y-2"><h3 class="h2">أين تشتريه</h3>${l.map(b => `<a class="btn btn-ghost w-full justify-between" href="${esc(b.url)}" target="_blank" rel="${b.affiliate ? 'sponsored ' : ''}nofollow noopener noreferrer"><span>${esc(b.store)}</span>${b.affiliate ? '<span class="tag warn">رابط تسويقي</span>' : ''}</a>`).join('')}
    <p class="hint">الأسعار في المتاجر قد تختلف عن السعر المعروض هنا.${l.some(b => b.affiliate) ? ' الروابط الموسومة "تسويقي" قد تمنح الموقع عمولة دون أي تكلفة عليك.' : ''}</p></section>`;
};
const SRC = { price: 'السعر', cpu: 'المعالج', camera: 'الكاميرا', display: 'الشاشة', specs: 'المواصفات' };

async function open(id, opt = {}) {
  let d;
  try { d = (await api.get(`/phones/${encodeURIComponent(id)}`, { headers: { 'X-Device': DEVICE } })).data; }
  catch (e) { return sheet(head('تعذّر التحميل') + `<p class="px-4">${esc(errMsg(e))}</p>`); }
  const p = norm(d), rv = d.reviews || [];
  const scoreMetrics = [
    ['cpuScore', 'قوة المعالج', COLORS.cpu],
    ['cameraScore', 'الكاميرا', COLORS.camera],
    ['displayScore', 'الشاشة', COLORS.display]
  ].filter(([key]) => Number.isFinite(p[key]) && p[key] >= 0 && p[key] <= 100);
  const scoreOverview = scoreMetrics.length ? `<section class="card score-panel">
    <div><h3 class="h2">لمحة عن الأداء</h3><p class="hint">مؤشرات مختصرة تساعدك على قراءة المواصفات.</p></div>
    <div class="score-grid">${scoreMetrics.map(([key, label, color]) => `<div class="score-item">
      <div class="flex justify-between gap-2"><b>${label}</b><span class="ltr">${Math.round(p[key])}/100</span></div>
      <div class="score-meter"><i style="width:${Math.round(p[key])}%;--score-color:${color}"></i></div>
    </div>`).join('')}</div>
  </section>` : '';
  const alternatives = (d.alternatives || []).map(item => ({ ...item, phone: norm(item.phone) }));
  const alternativesSection = alternatives.length ? `<section class="space-y-3">
    <div class="alternatives-heading"><div><h3 class="h2">منافسون يستحقون نظرة</h3><p class="hint">بدائل قريبة أو أقوى، بسعر مماثل أو أعلى حتى 15٪، مع خيارات أوفر عند توفرها.</p></div><span class="tag">${alternatives.length === 1 ? 'بديل واحد' : alternatives.length === 2 ? 'بديلان' : `${alternatives.length} بدائل`}</span></div>
    <div class="alternatives-grid">${alternatives.map((item, index) => {
      const phone = item.phone;
      const relation = item.gain >= 8 ? ['أقوى إجمالاً', 'ok'] : item.gain <= -5 ? ['أوفر', 'warn'] : ['منافس قريب', ''];
      const price = item.priceDiff < 0 ? `أوفر بـ ${money(-item.priceDiff)}` : item.priceDiff > 0 ? `أعلى بـ ${money(item.priceDiff)}` : 'السعر نفسه';
      const detail = item.gain >= 8 ? `أداء أفضل بنحو ${item.gain}% · ${price}` : item.gain <= -5 ? `أداء أقل بنحو ${-item.gain}% · ${price}` : `أداء قريب · ${price}`;
      return `<article class="card alternative-card fade${tierCls(phone)}">
        <div class="alternative-main">${tile(phone)}<div class="min-w-0 flex-1"><span class="hint">بديل ${index + 1} · ${esc(phone.brand)}</span><h4 class="alternative-name"><bdi>${phone.name}</bdi></h4><span class="hint">${phone.year}</span></div></div>
        <div class="alternative-price"><strong class="ltr">${money(phone.price)}</strong><span class="tag ${relation[1]}">${relation[0]}</span></div>
        <p class="hint">${detail}</p>
        <div class="alternative-actions"><button data-open="${phone.id}" class="btn btn-ghost btn-sm flex-1">عرض الهاتف</button>${cmpChip(phone.id)}${favoriteButton(phone.id)}</div>
        ${tierWm(phone)}
      </article>`;
    }).join('')}</div>
  </section>` : `<section class="card alternatives-empty"><span class="alternatives-spark" aria-hidden="true">✦</span><div><h3 class="h2">نبحث عن منافسين مناسبين</h3><p class="hint">لا توجد حالياً هواتف أخرى قريبة في الأداء والسعر من هذا الهاتف.</p></div></section>`;
  VOTE = { id: p.id, up: d.up, down: d.down, votes: d.votes, approval: d.approval, myVote: d.myVote || 0, myReason: d.myReason || null, reasons: { ...(d.reasons || {}) } };
  document.title = `${d.brand} ${d.name} · ${HOME_TITLE}`;
  const row = (a, b, field) => `<div><dt>${a}</dt><dd class="detail-value">${b}</dd>${field ? `<button class="btn btn-ghost btn-sm spec-report" data-report="${field}" aria-label="الإبلاغ عن عدم دقة ${a}" title="الإبلاغ عن عدم دقة ${a}">غير دقيقة</button>` : ''}</div>`;
  const srcRow = f => { const e = p.evidence.filter(x => x.field === f);
    return `<div><dt>${SRC[f]}</dt><dd>${e.length ? e.map(x => `<span class="tag ok">موثّق</span> ${x.url ? `<a href="${x.url}" target="_blank" rel="noopener noreferrer nofollow" style="color:var(--acc);text-decoration:underline">${x.label}</a>` : x.label} <span class="hint">${x.asOf}</span>`).join('<br>') : '<span class="tag warn">تقدير</span>'}</dd></div>`; };
  sheet(head(`<bdi>${p.name}</bdi>`) + `
  <div class="px-4 pb-10 space-y-4">
    <section class="phone-hero card${tierCls(p)}">${tierRibbon(p)}
      <div class="phone-hero-main">${tile(p)}<div class="min-w-0"><div class="flex flex-wrap gap-2"><span class="tag">${p.brand}</span><span class="tag">${p.year}</span></div>
        <h3 class="phone-hero-name"><bdi>${p.name}</bdi></h3><p class="hint">نظرة أوضح على الأداء والقيمة قبل اتخاذ قرارك.</p></div></div>
      <div class="phone-hero-foot"><div><span class="hint">السعر التقريبي</span><strong class="phone-hero-price ltr">${money(p.price)}</strong><span class="hint">${p.priceAsOf ? 'بتاريخ ' + esc(p.priceAsOf) : 'غير موثّق'}</span></div><div class="phone-hero-votes">${approvalText(p)}</div></div>
      ${tierWm(p)}
    </section>
    <div class="flex justify-end">${favoriteButton(p.id)}</div>
    ${voteBox()}
    ${scoreOverview}
    <dl class="card px-4">
      ${row('الشركة', p.brand)}${row('سنة الإصدار', p.year)}${row('المعالج', `<bdi>${p.chip}</bdi>`, 'chip')}
      ${row('الرام', p.ram + 'GB', 'ram')}${row('التخزين', p.storage >= 1024 ? (p.storage / 1024) + 'TB' : p.storage + 'GB', 'storage')}${row('الشاشة', p.screen, 'screen')}
      ${row('الكاميرات', `<bdi>${p.cameras}</bdi>`, 'cameras')}${row('البطارية', p.battery.toLocaleString('en-US') + 'mAh', 'battery')}${row('الشحن السلكي', p.charging + 'W', 'charging')}
      ${p.weight ? row('الوزن', p.weight + 'g', 'weight') : ''}${p.updateYears != null ? row('مدة التحديثات', p.updateYears + ' سنوات', 'updateYears') : ''}${d.updatedAt ? row('آخر تحديث للبيانات', new Date(d.updatedAt).toLocaleDateString('en-GB')) : ''}
    </dl>
    <p class="hint">هل وجدت مواصفة غير دقيقة؟ أبلغنا من الزر بجانبها.</p>
    ${alternativesSection}
    <button class="btn btn-ghost w-full" data-upgrade="${p.id}">هل يستحق الترقية من هاتفي الحالي؟</button>
    <section class="card px-4"><h3 class="h2 pt-4">مصادر البيانات</h3><dl>${['price', 'cpu', 'camera', 'display', 'specs'].map(srcRow).join('')}</dl></section>
    ${buyHtml(d.buyLinks)}
    <section class="card p-4">
      <h3 class="h2 mb-3">تجارب المستخدمين</h3>
      <div class="space-y-4">${rv.length ? rv.map(x => `<div>
        <div class="flex justify-between text-[14px]"><b>${esc(x.name || 'مستخدم')}</b><span class="hint">${new Date(x.createdAt).toLocaleDateString('en-GB')}</span></div>
        <p class="mt-1">${esc(x.text)}</p></div>`).join('')
        : `<p class="hint">لا توجد تعليقات بعد. كن أول من يشارك تجربته.</p>`}</div>
    </section>
    <section class="card p-4 space-y-3">
      <h3 class="h2">اكتب تعليقاً (اختياري)</h3>
      <p class="hint">التعليق منفصل عن التأييد، وتعليق واحد لكل جهاز على كل هاتف.</p>
      <input id="rn" class="field" type="text" maxlength="30" placeholder="اسمك (اختياري)">
      <input id="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;inset-inline-start:-9999px;width:1px;height:1px;opacity:0">
      <textarea id="rt" class="field" rows="3" maxlength="400" placeholder="كيف كانت تجربتك مع هذا الهاتف؟ (10 أحرف على الأقل)"></textarea>
      <p id="err" class="hint" style="color:var(--bad);white-space:pre-line"></p>
      <button data-send="${p.id}" class="btn w-full">نشر التعليق</button>
    </section>
  </div>`);
  paintVote();
  if (!opt.noPush && phoneId() !== id) history.pushState(null, '', '/phone/' + id + '#' + encodeState());
}

async function send(id) {
  try {
    await api.post(`/phones/${encodeURIComponent(id)}/reviews`, { name: $('#rn').value.trim(), text: $('#rt').value.trim(), website: $('#hp').value });
    await open(id, { noPush: true });
  } catch (e) { $('#err').textContent = errMsg(e); }
}

/* اقتراح هاتف: إرسال JSON عبر Axios، ويبقى قيد المراجعة حتى يقبله الأدمن */
const EXAMPLE = { brand: 'Brand', name: 'Phone Model X', year: 2026, price: 399, priceAsOf: '2026-12-15', chip: 'Chip Name', ram: 8, storage: 128, battery: 5000, charging: 45, weight: 190, updateYears: 5, screen: '6.7 بوصة · AMOLED · 120Hz', cameras: '50MP + 8MP عريضة', cpuScore: 60, cameraScore: 55, displayScore: 80, evidence: [{ field: 'price', label: 'اسم المصدر', url: 'https://example.com/page', asOf: '2026-12-15' }] };
function suggest() {
  sheet(head('اقترح هاتفاً') + `
  <div class="px-4 pb-10 space-y-3">
    <p class="hint">عدّل بيانات المثال وأرسلها. لا يقبل الأدمن الهاتف إلا إذا كانت له مصادر (evidence) وتواريخ ودرجات المعالج والكاميرا والشاشة (0 إلى 100).</p>
    <textarea id="sj" rows="18" class="field code">${esc(JSON.stringify(EXAMPLE, null, 2))}</textarea>
    <p id="serr" class="hint" style="white-space:pre-line"></p>
    <button data-sug class="btn w-full">إرسال للمراجعة</button>
  </div>`);
}
async function sendSug() {
  const out = $('#serr'); out.style.color = 'var(--bad)';
  let body;
  try { body = JSON.parse($('#sj').value); } catch { out.textContent = 'صيغة JSON غير صحيحة'; return; }
  try { const { data } = await api.post('/submissions', body); out.style.color = 'var(--ok)'; out.textContent = data.message; }
  catch (e) { out.textContent = errMsg(e); }
}

/* الأحداث */
document.addEventListener('click', async e => {
  const g = s => e.target.closest(s); let x;
  if (g('[data-close]')) return close();
  if ((x = g('[data-open]'))) return open(x.dataset.open);
  if ((x = g('[data-report]'))) {
    x.disabled = true;
    try {
      const { data } = await api.post(`/phones/${encodeURIComponent(VOTE.id)}/reports`, { field: x.dataset.report });
      x.textContent = 'تم الإبلاغ';
      toast(data.message);
    } catch (err) {
      x.disabled = false;
      toast(errMsg(err));
    }
    return;
  }
  if ((x = g('[data-send]'))) return send(x.dataset.send);
  if (g('[data-sug]')) return sendSug();
  if (g('[data-suggest]')) return suggest();
  if (g('[data-retry]')) return results();
  if ((x = g('[data-b]'))) { S.budget = +x.dataset.b; syncBudget(); chips(); return results(); }
  if ((x = g('[data-mode]'))) { S.mode = x.dataset.mode; syncControls(); return results(); }
  if ((x = g('[data-a]'))) {
    const k = x.dataset.k, a = x.dataset.a, p = S.picks.find(q => q.k === k);
    if (a === 'add') { S.picks.push({ k, w: Math.max(1, 5 - S.picks.length) }); added = k; }
    else if (a === 'rm') S.picks = S.picks.filter(q => q.k !== k);
    else if (a === 'inc' && p && p.w < 5) p.w++;
    else if (a === 'dec' && p && p.w > 1) p.w--;
    picks(); results();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
$('#budget').addEventListener('input', e => { S.budget = (parseFloat(e.target.value) || 0) / (RATES[S.cur] || 1); chips(); results(); });
$('#cur').addEventListener('change', e => { S.cur = e.target.value; syncControls(); chips(); results(); });
$('#verified').addEventListener('change', e => { S.verified = e.target.checked; results(); });

/* المقارنة: حتى 3 هواتف */
const est = (p, f) => (p.evidence || []).some(e => e.field === f) ? '' : ' <span class="hint">(تقدير)</span>';
const CMP_ROWS = [
  ['السعر', p => money(p.price), p => -p.price],
  ['المعالج', p => p.chip, null],
  ['درجة المعالج', p => Math.round(p.cpuScore) + '/100' + est(p, 'cpu'), p => p.cpuScore],
  ['درجة الكاميرا', p => Math.round(p.cameraScore) + '/100' + est(p, 'camera'), p => p.cameraScore],
  ['درجة الشاشة', p => Math.round(p.displayScore) + '/100' + est(p, 'display'), p => p.displayScore],
  ['الرام', p => p.ram + 'GB', p => p.ram],
  ['التخزين', p => p.storage >= 1024 ? p.storage / 1024 + 'TB' : p.storage + 'GB', p => p.storage],
  ['البطارية', p => p.battery.toLocaleString('en-US') + 'mAh', p => p.battery],
  ['الشحن', p => p.charging + 'W', p => p.charging],
  ['الوزن', p => p.weight ? p.weight + 'g' : '—', p => p.weight ? -p.weight : null],
  ['التحديثات', p => p.updateYears != null ? p.updateYears + ' سنوات' : '—', p => p.updateYears],
  ['التأييد', p => p.votes >= 5 ? p.approval + '% (' + p.votes + ')' : 'لا أصوات كافية', p => p.votes >= 5 ? p.trust : null],
  ['الشاشة', p => p.screen, null],
  ['الكاميرات', p => p.cameras, null]
];
function cmpBar() {
  const bar = $('#cmpbar');
  bar.classList.toggle('hidden', !CMP.length);
  bar.innerHTML = `<span class="flex-1 font-medium">${CMP.length < 2 ? 'اختر هاتفاً آخر للمقارنة' : `${CMP.length} هواتف للمقارنة`}</span>
    <button class="btn btn-ghost btn-sm" data-cmp-clear>مسح</button><button class="btn btn-sm" data-cmp-open ${CMP.length < 2 ? 'disabled' : ''}>قارن</button>`;
}
function toggleCmp(id) {
  const i = CMP.indexOf(id);
  if (i >= 0) CMP.splice(i, 1);
  else if (CMP.length >= 3) return toast('يمكن مقارنة 3 هواتف كحد أقصى');
  else CMP.push(id);
  document.querySelectorAll('[data-cmp]').forEach(b => b.setAttribute('aria-pressed', CMP.includes(b.dataset.cmp)));
  cmpBar();
}
function openCmp() {
  const ps = CMP.map(id => KNOWN.get(id)).filter(Boolean);
  if (ps.length < 2) return;
  trackAnalytics('comparison', ps.map(p => p.id));
  const wins = ps.map(() => []);
  const rows = CMP_ROWS.map(([label, show, key]) => {
    let best = [];
    if (key) {
      const v = ps.map(key), ok = v.filter(x => x != null), m = Math.max(...ok);
      if (ok.length >= 2 && ok.some(x => x !== m)) best = v.map((x, i) => (x === m ? i : -1)).filter(i => i >= 0);
    }
    best.forEach(i => wins[i].push(label));
    return `<tr><td>${label}</td>${ps.map((p, i) => `<td class="${best.includes(i) ? 'best' : ''}">${show(p)}</td>`).join('')}</tr>`;
  }).join('');
  const sum = ps.map((p, i) => wins[i].length ? `<p><b><bdi>${p.name}</bdi></b> أفضل في: ${wins[i].join('، ')}.</p>` : '').join('');
  sheet(head('مقارنة الهواتف') + `<div class="px-4 pb-10 space-y-4">
    <div class="card p-4 space-y-2 leading-7">${sum || '<p>الهواتف متقاربة جداً في الأرقام.</p>'}</div>
    <div class="card overflow-x-auto"><table class="cmp"><thead><tr><th></th>${ps.map(p => `<th><div class="flex items-center gap-2">${tile(p)}<b><bdi>${p.name}</bdi></b></div>${p.valueTier ? `<div class="mt-2">${tierBadge(p)}</div>` : ''}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint">الخلية الملوّنة هي الأفضل في ذلك الصف. درجات المعالج والكاميرا والشاشة تقديرية ما لم يظهر لها مصدر في صفحة الهاتف.</p></div>`);
}

/* الوضع الداكن والأحداث الجديدة */
function themeLabel() { const b = document.querySelector('[data-theme-toggle]'); if (b) b.textContent = document.documentElement.dataset.theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'; }
document.addEventListener('click', e => {
  const g = s => e.target.closest(s); let x;
  if (g('[data-analytics-allow]')) setAnalyticsConsent(true);
  else if (g('[data-analytics-deny]')) setAnalyticsConsent(false);
  else if (g('[data-analytics-settings]')) showAnalyticsConsent(true);
  else if (g('[data-account]')) accountSheet();
  else if (g('[data-favorites-open]')) showFavorites();
  else if ((x = g('[data-auth-mode]'))) accountSheet(x.dataset.authMode);
  else if (g('[data-logout]')) { clearAccount(); hideSheet(); results(); toast('تم تسجيل الخروج'); }
  else if ((x = g('[data-favorite]'))) toggleFavorite(x.dataset.favorite);
  else if (g('[data-theme-toggle]')) {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('pf_theme', t); } catch (er) { /* ignore */ }
    themeLabel();
  } else if ((x = g('[data-cmp]'))) toggleCmp(x.dataset.cmp);
  else if (g('[data-cmp-clear]')) { CMP.length = 0; document.querySelectorAll('[data-cmp]').forEach(b => b.setAttribute('aria-pressed', 'false')); cmpBar(); }
  else if (g('[data-cmp-open]')) openCmp();
  else if ((x = g('[data-os]'))) { S.os = x.dataset.os; syncControls(); results(); }
  else if ((x = g('[data-brand]'))) { const b = x.dataset.brand; S.brands = S.brands.includes(b) ? S.brands.filter(y => y !== b) : [...S.brands, b]; syncControls(); results(); }
  else if (g('[data-share]')) share();
  else if ((x = g('[data-profile]'))) { S.picks = PROFILES[x.dataset.profile][1].map(([k, w]) => ({ k, w })); S.mode = 'prio'; syncControls(); picks(); results(); }
});
document.addEventListener('submit', async e => {
  const form = e.target;
  if (!form.matches('#accountForm')) return;
  e.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  const error = $('#accountError');
  button.disabled = true;
  error.textContent = '';
  try {
    const { data } = await api.post(`/account/${form.dataset.mode}`, {
      username: $('#accountUsername').value,
      password: $('#accountPassword').value
    });
    AUTH_TOKEN = data.token;
    AUTH_USER = data.username;
    let warning = '';
    try { localStorage.setItem('pf_token', AUTH_TOKEN); } catch (storageError) { warning = 'لن تبقى جلسة الدخول بعد إغلاق الصفحة.'; }
    try { await loadAccount(); }
    catch (loadError) { syncAccountButton(); warning = 'تم تسجيل الدخول، لكن تعذر تحميل المفضلة.'; }
    hideSheet();
    results();
    toast(warning || (form.dataset.mode === 'register' ? 'تم إنشاء الحساب وتسجيل الدخول' : 'تم تسجيل الدخول'));
  } catch (requestError) {
    error.textContent = errMsg(requestError);
  } finally {
    if (button.isConnected) button.disabled = false;
  }
});

/* هل يستحق الترقية؟ يختار الزائر هاتفه الحالي ونقارنه بالهاتف المعروض */
const VERDICT = { worth: ['يستحق الترقية', 'ok', 'تحسّن واضح في عدة جوانب.'], maybe: ['تحسّن متوسط', 'warn', 'قرّر بحسب أهمية الجوانب التي تتحسن عندك.'], skip: ['لا يستحق الترقية غالباً', 'bad', 'الفرق صغير مقارنة بما ستدفعه.'] };
let UP_LIST = [];
async function upgradeSheet(toId) {
  try { if (!UP_LIST.length) UP_LIST = (await api.get('/phones')).data; } catch (e) { return sheet(head('تعذّر التحميل') + `<p class="px-4">${esc(errMsg(e))}</p>`); }
  const to = UP_LIST.find(p => p.id === toId); if (!to) return;
  const opts = UP_LIST.filter(p => p.id !== toId).sort((a, b) => (a.brand + a.name).localeCompare(b.brand + b.name)).map(p => `<option value="${esc(p.id)}">${esc(p.brand)} ${esc(p.name)}</option>`).join('');
  sheet(head('هل يستحق الترقية؟') + `<div class="px-4 pb-10 space-y-4">
    <p class="hint leading-7">اختر هاتفك الحالي لنقارنه بـ <b><bdi>${esc(to.brand)} ${esc(to.name)}</bdi></b>. إن لم تجده في القائمة فقارن بين الأرقام يدوياً.</p>
    <select id="upfrom" class="field" data-to="${esc(toId)}"><option value="">اختر هاتفك الحالي…</option>${opts}</select>
    <div id="upres" aria-live="polite"></div></div>`);
}
async function upgradeRun(from, to) {
  const box = $('#upres'); if (!from) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="card skel" style="height:140px"></div>';
  let d; try { d = (await api.get('/upgrade', { params: { from, to } })).data; } catch (e) { box.innerHTML = `<div class="card p-4">${esc(errMsg(e))}</div>`; return; }
  const [vt, vc, vd] = VERDICT[d.verdict] || VERDICT.skip, diff = d.priceDiff;
  const rows = d.rows.map(r => { const dl = Math.round(r.delta * 100), cls = dl > 0 ? 'ok' : dl < 0 ? 'bad' : '';
    return `<div class="flex items-start justify-between gap-3 py-3" style="border-bottom:1px solid var(--line)"><div class="min-w-0"><div class="font-medium">${esc(r.label)}</div>
      <div class="hint"><bdi>${esc(r.fromDetail || '—')}</bdi> ← <bdi>${esc(r.toDetail || '—')}</bdi></div></div><span class="tag ${cls}" style="flex:none">${dl > 0 ? '+' : ''}${dl}%</span></div>`; }).join('');
  box.innerHTML = `<div class="card p-4 space-y-2"><span class="tag ${vc}">${vt}</span>
    <p>${vd} متوسط التحسّن في الجودة <b>${d.gain > 0 ? '+' : ''}${d.gain}%</b>، وعدد التحسّنات الكبيرة (20 نقطة فأكثر): <b>${d.bigGains}</b>.</p>
    <p class="hint">${diff > 0 ? `ستدفع فرق سعر تقريبي <b class="ltr">${money(diff)}</b> (أسعار الإطلاق، وقد تبيع هاتفك القديم).` : diff < 0 ? `الهاتف الجديد أرخص بـ <b class="ltr">${money(-diff)}</b> تقريباً.` : 'السعران متقاربان.'}</p></div>
    <div class="card px-4 mt-3">${rows || '<p class="hint p-4">لا توجد بيانات كافية للمقارنة.</p>'}</div>
    <p class="hint mt-3">مقارنة نظرية من الأرقام، ولا تقيس تجربتك الفعلية. الدرجات التقديرية غير الموثّقة تُقرَّب نحو الوسط.</p>`;
}
document.addEventListener('change', e => { if (e.target.id === 'upfrom') upgradeRun(e.target.value, e.target.dataset.to); });
const shareText = () => `نتيجتي في «هاتفك على مقاسك»: ${location.href}`;
document.addEventListener('click', e => {
  const g = s => e.target.closest(s); let x;
  if ((x = g('[data-upgrade]'))) upgradeSheet(x.dataset.upgrade);
  else if (g('[data-wa]')) window.open('https://wa.me/?text=' + encodeURIComponent(shareText()), '_blank', 'noopener');
  else if (g('[data-tg]')) window.open('https://t.me/share/url?url=' + encodeURIComponent(location.href) + '&text=' + encodeURIComponent('نتيجتي في «هاتفك على مقاسك»'), '_blank', 'noopener');
});

/* وضع التصفّح: بحث بالاسم، شركة، مواصفات محددة، وترتيب (الأحدث أو أفضل قيمة...) */
const SORT_OPTS = [['newest', 'الأحدث'], ['value', 'الأفضل قيمة مقابل السعر'], ['price_asc', 'الأرخص'], ['price_desc', 'الأغلى'], ['approval', 'الأكثر تأييداً'], ['cpu', 'الأقوى أداءً'], ['camera', 'الأفضل كاميرا'], ['battery', 'الأطول بطارية']];
const SORT_NOTE = { newest: 'مرتّبة بحسب سنة الإصدار (الأحدث أولاً).', value: 'مرتّبة بالجودة العامة مقسومة على جذر السعر، ضمن الفلاتر التي اخترتها.', price_asc: 'مرتّبة من الأرخص.', price_desc: 'مرتّبة من الأغلى.', approval: 'مرتّبة بتأييد المستخدمين (تقدير يراعي عدد الأصوات).', cpu: 'مرتّبة بدرجة المعالج.', camera: 'مرتّبة بدرجة الكاميرا.', battery: 'مرتّبة بسعة البطارية.' };
const MINS = [['fRam', 'ram', 'الرام', [0, 6, 8, 12], v => v ? `${v}GB فأكثر` : 'أي رام'], ['fStorage', 'storage', 'التخزين', [0, 128, 256, 512], v => v ? `${v}GB فأكثر` : 'أي تخزين'], ['fBattery', 'battery', 'البطارية', [0, 4500, 5000, 6000], v => v ? `${v}mAh فأكثر` : 'أي بطارية'], ['fCharge', 'charge', 'الشحن', [0, 30, 65, 100], v => v ? `${v}W فأكثر` : 'أي شحن']];
let BSHOWN = [], BTOTAL = 0;

function browseInit() {
  $('#sort').innerHTML = SORT_OPTS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  $('#specs').innerHTML = MINS.map(([id, , label, vals, fmt]) => `<div><label class="lb" for="${id}">${label}</label><select id="${id}" class="field">${vals.map(v => `<option value="${v}">${fmt(v)}</option>`).join('')}</select></div>`).join('')
    + `<div class="col-span-2"><label class="lb" for="fPrice">الحد الأعلى للسعر بالدولار (اختياري)</label><input id="fPrice" class="field" type="number" inputmode="numeric" min="0" dir="ltr" placeholder="مثلاً 600"></div>`;
}

browseInit();   // تُنشأ القوائم قبل ربط أحداثها

const browseRow = p => {
  const st = p.storage >= 1024 ? p.storage / 1024 + 'TB' : p.storage + 'GB';
  const main = S.sort === 'value' && p.valueScore != null ? [p.valueScore + '%', 'قيمة'] : S.sort === 'approval' ? [p.votes >= 5 ? p.approval + '%' : '—', p.votes >= 5 ? arVotes(p.votes) : 'لا أصوات كافية'] : [p.year, 'سنة الإصدار'];
  return `<div class="card row fade${tierCls(p)}">${tierWm(p)}
  <button class="flex items-center gap-3 flex-1 min-w-0 text-start" data-open="${p.id}">${tile(p)}
    <span class="flex-1 min-w-0 block"><span class="font-medium truncate block"><bdi>${p.name}</bdi></span>
    <span class="hint block"><span class="ltr">${money(p.price)}</span> · ${p.chip}</span>
    <span class="hint block">${p.ram}GB رام · ${st} · ${p.battery.toLocaleString('en-US')}mAh · ${p.charging}W</span>
    ${p.valueTier ? `<span class="block mt-1">${tierBadge(p)}</span>` : ''}</span>
    <span class="text-center shrink-0"><span class="font-bold block" style="color:var(--acc)">${main[0]}</span><span class="hint text-[12px]">${main[1]}</span></span></button>
  ${cmpChip(p.id)}${favoriteButton(p.id)}</div>`;
};

async function fetchBrowse(more = false) {
  const box = $('#results'), id = ++seq;
  if (more !== true) BSHOWN = [];
  let data;
  try {
    data = (await api.get('/search', { params: { q: S.q || undefined, brands: S.brands.join(',') || undefined, os: S.os || undefined, sort: S.sort,
      minRam: S.min.ram || undefined, minStorage: S.min.storage || undefined, minBattery: S.min.battery || undefined, minCharge: S.min.charge || undefined,
      maxPrice: S.maxPrice || undefined, limit: 12, offset: BSHOWN.length } })).data;
  } catch (e) {
    if (id !== seq) return;
    return void (box.innerHTML = `<div class="card p-6 text-center">${esc(errMsg(e))}<br><button class="btn btn-ghost btn-sm mt-3" data-retry>إعادة المحاولة</button></div>`);
  }
  if (id !== seq) return;
  const items = data.items.map(norm); items.forEach(p => KNOWN.set(p.id, p));
  if (S.q.trim().length >= 2) trackAnalytics('search', items.map(p => p.id));
  BSHOWN = BSHOWN.concat(items); BTOTAL = data.total;
  if (!BTOTAL) return void (box.innerHTML = empty('لا توجد هواتف بهذه المعايير. خفّف بعض الفلاتر أو غيّر البحث.'));
  box.innerHTML = `<div class="flex items-center justify-between gap-2 flex-wrap"><h2 class="h2">${BTOTAL} هاتفاً${S.brands.length ? ` من ${esc(S.brands.join('، '))}` : ''}</h2>
    <div class="flex gap-2"><button class="btn btn-ghost btn-sm" data-wa>واتساب</button><button class="btn btn-ghost btn-sm" data-share>نسخ / مشاركة</button></div></div>
    <p class="hint px-1">${SORT_NOTE[S.sort] || ''}${S.sort === 'newest' ? ' (الأحدث بحسب سنة الإصدار المسجّلة).' : ''}</p>`
    + BSHOWN.map(browseRow).join('')
    + (BSHOWN.length < BTOTAL ? `<button class="btn btn-ghost w-full" data-browse-more>عرض المزيد (${BTOTAL - BSHOWN.length})</button>` : '')
    + `<p class="hint text-center">الأسعار تقريبية، والدرجات التقديرية غير موثّقة ما لم يظهر لها مصدر في صفحة الهاتف.</p>`;
}

const bind = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
bind('#q', 'input', e => { S.q = e.target.value.trim(); results(); });
bind('#sort', 'change', e => { S.sort = e.target.value; results(); });
MINS.forEach(([id, k]) => bind('#' + id, 'change', e => { S.min[k] = Number(e.target.value) || 0; results(); }));
bind('#fPrice', 'input', e => { S.maxPrice = parseFloat(e.target.value) || 0; results(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-browse-more]')) fetchBrowse(true);
  else if (e.target.closest('[data-browse-reset]')) { S.q = ''; S.brands = []; S.os = ''; S.sort = 'newest'; S.min = { ram: 0, storage: 0, battery: 0, charge: 0 }; S.maxPrice = 0; syncControls(); results(); }
});

/* التأييد وعدم التأييد: صوت واحد لكل جهاز لكل هاتف، يمكن تغييره أو سحبه، وأسباب اختيارية عند عدم التأييد */
const ARR_UP = '<svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 10h-6v8H9v-8H3z"/></svg>';
const ARR_DOWN = '<svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21L3 11h6V3h6v8h6z"/></svg>';
const REASON_LABELS = { battery: 'بطارية ضعيفة', heat: 'حرارة عالية', camera: 'كاميرا مخيّبة', performance: 'أداء بطيء', screen: 'مشكلة في الشاشة', software: 'مشاكل في النظام', price: 'السعر مبالغ فيه', quality: 'جودة التصنيع' };
const approvalText = p => p.votes >= 5 ? `<span class="appr">${ARR_UP}${p.approval}%</span> <span class="hint">(${p.votes})</span>` : '<span class="hint">لا أصوات كافية بعد</span>';
let VOTE = null;   // حالة صندوق التصويت المفتوح

const arVotes = n => n === 1 ? 'صوت واحد' : n === 2 ? 'صوتان' : n >= 3 && n <= 10 ? `${n} أصوات` : `${n} صوتاً`;
const voteSummary = v => v.votes >= 5 ? `${v.approval}% يوصون به · ${arVotes(v.votes)}` : v.votes ? `${arVotes(v.votes)} · تظهر النسبة بعد 5 أصوات` : 'كن أول من يصوّت';
const voteBox = () => `<section class="card p-4 space-y-3" id="votebox">
  <div class="flex items-center justify-between gap-3">
    <div class="min-w-0"><h3 class="h2">هل تنصح بهذا الهاتف؟</h3><p class="hint" id="vsum"></p></div>
    <div class="flex gap-2 shrink-0">
      <button class="vbtn up" data-vote="1" aria-pressed="false" aria-label="تأييد">${ARR_UP}<span id="vup"></span></button>
      <button class="vbtn down" data-vote="-1" aria-pressed="false" aria-label="عدم تأييد">${ARR_DOWN}<span id="vdown"></span></button>
    </div></div>
  <div class="vbar" id="vbar"><i></i></div>
  <div id="vreason"></div>
  <p class="hint" id="vreasons"></p></section>`;

function paintVote() {
  const v = VOTE; if (!v || !$('#votebox')) return;
  $('#vup').textContent = v.up; $('#vdown').textContent = v.down; $('#vsum').textContent = voteSummary(v);
  $('#votebox [data-vote="1"]').setAttribute('aria-pressed', v.myVote === 1);
  $('#votebox [data-vote="-1"]').setAttribute('aria-pressed', v.myVote === -1);
  const bar = $('#vbar'); bar.style.display = v.votes ? '' : 'none'; bar.firstElementChild.style.width = v.votes ? Math.round(v.up / v.votes * 100) + '%' : '0';
  $('#vreason').innerHTML = v.myVote === -1 ? `<p class="hint mb-2">ما السبب؟ (اختياري)</p><div class="flex flex-wrap gap-2">${Object.entries(REASON_LABELS).map(([k, l]) => `<button class="chip" data-reason="${k}" aria-pressed="${v.myReason === k}">${l}</button>`).join('')}</div>` : '';
  const rs = Object.entries(v.reasons || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  $('#vreasons').textContent = rs.length ? 'أسباب عدم التأييد: ' + rs.map(([k, n]) => `${REASON_LABELS[k] || k} (${n})`).join(' · ') : '';
}

async function castVote(vote, reason) {
  const v = VOTE; if (!v) return;
  try {
    const { data } = await api.put(`/phones/${encodeURIComponent(v.id)}/vote`, reason ? { vote, reason } : { vote });
    const old = v.myVote === -1 ? v.myReason : null, nw = data.myVote === -1 ? (reason || null) : null;
    if (old) v.reasons[old] = Math.max(0, (v.reasons[old] || 0) - 1);
    if (nw) v.reasons[nw] = (v.reasons[nw] || 0) + 1;
    Object.assign(v, { up: data.up, down: data.down, votes: data.votes, approval: data.approval, myVote: data.myVote, myReason: nw });
    paintVote(); results();
  } catch (e) { toast(errMsg(e)); }
}
document.addEventListener('click', e => {
  const g = s => e.target.closest(s); let x;
  if ((x = g('[data-vote]')) && VOTE) { const n = Number(x.dataset.vote); castVote(VOTE.myVote === n ? 0 : n); }
  else if ((x = g('[data-reason]')) && VOTE) castVote(-1, VOTE.myReason === x.dataset.reason ? undefined : x.dataset.reason);
});

const skeleton = () => '<div class="card skel" style="height:230px"></div>' + '<div class="card skel" style="height:72px"></div>'.repeat(3);
(async function init() {
  chips(); profiles(); themeLabel(); showAnalyticsConsent(); $('#results').innerHTML = skeleton();
  try { TIER_LIST = (await api.get('/tiers')).data; TIERS = Object.fromEntries(TIER_LIST.map(t => [t.key, t.name])); }
  catch (e) { console.warn('تعذّر تحميل تعريفات فئات القيمة؛ استخدام التعريفات المضمنة.', e); }
  try { CRIT = (await api.get('/criteria')).data; } catch (e) { /* نستخدم القائمة الاحتياطية */ }
  let saved = ''; try { saved = localStorage.getItem('pf_state') || ''; } catch (e) { /* ignore */ }
  const fromLink = location.hash.length > 1;
  if (fromLink || saved) applyState(fromLink ? location.hash.slice(1) : saved);
  try { BRANDS = (await api.get('/brands')).data; } catch (e) { /* بدون فلتر الشركات */ }
  S.brands = S.brands.filter(b => BRANDS.includes(b));
  if (Object.keys(RATES).length > 1) { $('#cur').innerHTML = Object.keys(RATES).map(c => `<option>${c}</option>`).join(''); $('#cur').classList.remove('hidden'); }
  try { await loadAccount(); } catch (e) { toast(`تعذّر تحميل الحساب: ${errMsg(e)}`); }
  syncControls(); chips(); picks(); results();
  const pid = phoneId(); if (pid) open(pid, { noPush: true });
})();
