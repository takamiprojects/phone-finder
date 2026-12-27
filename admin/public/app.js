const api = axios.create({ baseURL: `${window.API_URL}/api/admin`, timeout: 10000 });
api.interceptors.request.use(c => { const t = sessionStorage.getItem('tok'); if (t) c.headers.Authorization = 'Bearer ' + t; return c; });
api.interceptors.response.use(r => r, e => {
  if (e.response && e.response.status === 401 && !String(e.config.url).endsWith('/login')) { logout(); toast('انتهت الجلسة، سجّل الدخول من جديد', false); }
  return Promise.reject(e);
});

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const errMsg = e => {
  const d = e.response && e.response.data;
  if (d && d.details && d.details.length) return d.details.map(x => `${x.field}: ${x.message}`).join('\n');
  return (d && d.error) || 'تعذّر الاتصال بالسيرفر';
};
const fmtDate = d => new Date(d).toLocaleDateString('en-GB');

const TABS = [['pending', 'قيد المراجعة'], ['approved', 'المقبولة'], ['rejected', 'المرفوضة'], ['reports', 'بلاغات المواصفات'], ['reviews', 'التعليقات'], ['analytics', 'اهتمامات الزوار'], ['audit', 'السجل'], ['admins', 'المشرفون'], ['sessions', 'الجلسات']];
const ST = { pending: ['قيد المراجعة', 'warn'], approved: ['مقبول', 'ok'], rejected: ['مرفوض', 'bad'] };
const SCORES = ['cpuScore', 'cameraScore', 'displayScore'];
const GROUPS = [
  ['البيانات الأساسية', [['brand', 'الشركة', 'text'], ['name', 'اسم الهاتف', 'text'], ['year', 'سنة الإصدار', 'number'], ['price', 'السعر بالدولار', 'number'], ['priceAsOf', 'تاريخ هذا السعر', 'date', 'req']]],
  ['المواصفات', [['chip', 'المعالج', 'text', 'full'], ['ram', 'الرام (GB)', 'number'], ['storage', 'التخزين (GB)', 'number'], ['battery', 'البطارية (mAh)', 'number'], ['charging', 'الشحن (W)', 'number'], ['weight', 'الوزن (g)', 'number'], ['updateYears', 'سنوات التحديثات', 'number'], ['screen', 'الشاشة', 'text', 'full'], ['cameras', 'الكاميرات', 'text', 'full']]],
  ['الدرجات (0 إلى 100)', [['cpuScore', 'المعالج', 'number', 'req'], ['cameraScore', 'الكاميرا', 'number', 'req'], ['displayScore', 'الشاشة', 'number', 'req']]]
];
const buyText = p => (p.buyLinks || []).map(b => [b.store, b.url, b.affiliate ? 1 : 0].join(' | ')).join('\n');
function parseBuy(txt) {
  return txt.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [store, url, aff] = l.split('|').map(x => x.trim()); return { store, url, affiliate: aff === '1' }; });
}
const EV_FIELDS = 'price, cpu, camera, display, specs';
const missing = p => [...SCORES, 'priceAsOf'].filter(k => p[k] == null).concat(p.evidence && p.evidence.length ? [] : ['evidence']);
const evText = p => (p.evidence || []).map(e => [e.field, e.label, e.url || '', e.asOf].join(' | ')).join('\n');
function parseEvidence(txt) {
  return txt.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [field, label, url, asOf] = l.split('|').map(x => x.trim());
    return { field, label, url: url || '', asOf };
  });
}
let tab = 'pending', items = [], counts = {}, q = '', staleOnly = false, page = 1, pages = 1, pageSize = 20;
let sort = 'newest', selected = new Set(), adminRole = sessionStorage.getItem('adminRole') || 'editor';
let analyticsDays = 30, analyticsData = null;
const STALE_DAYS = 90;
const lastVerified = p => [p.priceAsOf, ...(p.evidence || []).map(e => e.asOf)].filter(Boolean).sort().pop();
const isStale = p => { const d = lastVerified(p); return !d || (Date.now() - new Date(d).getTime()) / 864e5 > STALE_DAYS; };

/* إشعارات ونافذة تأكيد */
function toast(msg, ok = true) {
  const t = document.createElement('div'); t.className = 'toast' + (ok ? '' : ' bad'); t.style.whiteSpace = 'pre-line'; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 3600);
}
function confirmBox(text, label = 'تأكيد') {
  return new Promise(res => {
    const m = $('#modal'); m.style.display = 'grid';
    m.innerHTML = `<div class="card p-5 w-full max-w-sm up"><p class="mb-5">${esc(text)}</p>
      <div class="flex gap-2 justify-end"><button class="btn btn-ghost" data-no>إلغاء</button><button class="btn btn-bad" data-yes>${esc(label)}</button></div></div>`;
    const done = v => { m.style.display = 'none'; m.innerHTML = ''; res(v); };
    m.querySelector('[data-yes]').onclick = () => done(true);
    m.querySelector('[data-no]').onclick = () => done(false);
    m.querySelector('[data-yes]').focus();
  });
}

/* الدخول والخروج */
function view() {
  const logged = !!sessionStorage.getItem('tok');
  $('#login').classList.toggle('hidden', logged);
  $('#app').classList.toggle('hidden', !logged);
  if (logged) load();
}
function logout() {
  sessionStorage.removeItem('tok'); sessionStorage.removeItem('adminRole'); close();
  adminRole = 'editor'; view();
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); $('#lerr').textContent = '';
  try {
    const { data } = await api.post('/login', { username: $('#u').value, password: $('#pw').value });
    sessionStorage.setItem('tok', data.token); sessionStorage.setItem('adminRole', data.role);
    adminRole = data.role; $('#pw').value = ''; view();
  } catch (err) { $('#lerr').textContent = errMsg(err); }
});

/* التنقل والإحصاءات */
function chrome() {
  const nav = TABS.filter(([k]) => adminRole === 'owner' || !['admins', 'sessions'].includes(k))
    .map(([k, l]) => `<button class="nav" data-tab="${k}" aria-current="${k === tab}"><span>${l}</span>${['pending', 'approved', 'rejected'].includes(k) ? `<b>${counts[k] || 0}</b>` : k === 'reports' && counts.reports ? `<b>${counts.reports}</b>` : ''}</button>`).join('');
  $('#navSide').innerHTML = nav; $('#navTop').innerHTML = nav;
  $('#title').textContent = TABS.find(t => t[0] === tab)[1];
  $('#stats').classList.toggle('hidden', !['pending', 'approved', 'rejected'].includes(tab));
  $('#listToolbar').classList.toggle('hidden', tab === 'analytics');
  document.querySelectorAll('.phone-export').forEach(el => el.classList.toggle('hidden', adminRole !== 'owner' || !['pending', 'approved', 'rejected'].includes(tab)));
  $('#phoneSort').classList.toggle('hidden', !['pending', 'approved', 'rejected'].includes(tab));
  const warn = counts.badScores ? `<div class="card p-4 col-span-full" style="border-color:var(--bad);background:var(--bad-bg)"><b style="color:var(--bad)">تنبيه:</b> ${counts.badScores} هاتفاً مقبولاً بدرجات خارج المدى 0 إلى 100 (غالباً بيانات قديمة بوحدة مختلفة). تُعامل كـ"لا بيانات" في الترتيب حتى تُصحَّح: عدّلها من هنا أو أعد تشغيل <span class="ltr">npm run seed</span>.</div>` : '';
  $('#stats').innerHTML = warn + ['pending', 'approved', 'rejected'].map(k =>
    `<button class="card stat text-start" data-stat="${k}" data-tab="${k}"><span class="hint">${ST[k][0]}</span><b>${counts[k] || 0}</b><span class="stat-link">عرض القائمة ←</span></button>`).join('') +
    `<button class="card stat text-start" data-stat="stale" data-stale><span class="hint">تحتاج تحديثاً <span class="stat-note">أكثر من ${STALE_DAYS} يوماً</span></span><b>${counts.stale || 0}</b><span class="stat-link">مراجعة البيانات ←</span></button>`;
}

async function load() {
  $('#list').innerHTML = `<div class="card p-6 text-center mute">جارٍ التحميل...</div>`;
  try {
    if (tab === 'analytics') {
      analyticsData = (await api.get('/analytics', { params: { days: analyticsDays } })).data;
    } else if (tab === 'reviews' || tab === 'audit' || tab === 'reports') {
      const { data } = await api.get(`/${tab}`, { params: { q, page, pageSize } });
      items = data.items; page = data.page; pages = data.pages;
      if (tab === 'reports') counts.reports = data.pending;
    } else if (tab === 'admins' || tab === 'sessions') {
      const { data } = await api.get(`/${tab}`, { params: { q, page, pageSize } });
      items = data.items; page = data.page; pages = data.pages;
    } else {
      const { data } = await api.get('/phones', { params: { status: tab, q, page, pageSize, sort, stale: staleOnly ? 1 : undefined } });
      items = data.items; counts = data.counts; page = data.page; pages = data.pages;
    }
    chrome(); draw();
  } catch (e) { $('#list').innerHTML = `<div class="card p-6 text-center">${esc(errMsg(e))}</div>`; }
}

function pager() {
  if (pages <= 1) return '';
  return `<div class="pager"><span class="hint">صفحة ${page} من ${pages}</span>
    <div class="flex gap-2"><button class="btn btn-ghost btn-sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>السابق</button>
    <button class="btn btn-ghost btn-sm" data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>التالي</button></div></div>`;
}

function draw() {
  const box = $('#list');
  if (tab === 'analytics') {
    const phoneName = p => p ? `${p.brand} ${p.name}` : 'هاتف محذوف';
    const rows = (list, label) => list.length ? `<ol class="insight-list">${list.map((item, index) => {
      const title = label(item);
      const pct = Math.max(4, Math.round(item.count / list[0].count * 100));
      return `<li><span class="insight-rank">${index + 1}</span><div class="insight-content"><div class="flex justify-between gap-3"><b>${esc(title)}</b><span class="hint">${item.count}</span></div><div class="insight-track"><i style="width:${pct}%"></i></div></div></li>`;
    }).join('')}</ol>` : `<p class="hint">لا توجد بيانات بعد. يتطلب القياس موافقة الزائر.</p>`;
    const priorityRows = analyticsData.priorities.map(p => ({
      ...p,
      count: p.count,
      label: `${p.label} · الأهمية: ${p.weights.map((n, i) => `${i + 1}=${n}`).join('، ')}`
    }));
    box.innerHTML = `<div class="insights-head"><div><h2 class="h2">ما الذي يبحث عنه الزوار؟</h2><p class="hint">بيانات مجمّعة لمن وافقوا على الإحصاءات، دون إرسال نص البحث أو ربط الأحداث بهوية.</p></div>
      <label class="insight-range">الفترة<select id="analyticsDays" class="field"><option value="7" ${analyticsDays === 7 ? 'selected' : ''}>7 أيام</option><option value="30" ${analyticsDays === 30 ? 'selected' : ''}>30 يوماً</option><option value="90" ${analyticsDays === 90 ? 'selected' : ''}>90 يوماً</option><option value="365" ${analyticsDays === 365 ? 'selected' : ''}>365 يوماً</option></select></label></div>
      <div class="insight-summary"><article class="card"><span class="hint">إشارات مجمّعة</span><b>${analyticsData.totalEvents}</b></article><article class="card"><span class="hint">هواتف ظهرت بالبحث</span><b>${analyticsData.distinctPhones.searched}</b></article><article class="card"><span class="hint">أنواع الأولويات المختارة</span><b>${analyticsData.priorities.length}</b></article></div>
      <div class="insight-grid">
        <section class="card insight-card"><h3 class="h2">الأكثر ظهوراً في نتائج البحث</h3>${rows(analyticsData.searched, phoneName)}</section>
        <section class="card insight-card"><h3 class="h2">الأكثر مشاهدة للتفاصيل</h3>${rows(analyticsData.viewed, phoneName)}</section>
        <section class="card insight-card"><h3 class="h2">الأكثر ترشيحاً</h3>${rows(analyticsData.recommended, phoneName)}</section>
        <section class="card insight-card"><h3 class="h2">أولويات الاختيار وأوزانها</h3>${rows(priorityRows, p => p.label)}</section>
        <section class="card insight-card"><h3 class="h2">نطاقات الميزانية</h3>${rows(analyticsData.budgets, p => p.label)}</section>
        <section class="card insight-card"><h3 class="h2">الفلاتر المستخدمة</h3>${rows(analyticsData.filters, p => p.label)}</section>
        <section class="card insight-card"><h3 class="h2">المقارنات الأكثر تكراراً</h3>${rows(analyticsData.comparisons.map(c => ({ count: c.count, label: c.phones.map(phoneName).join(' × ') })), p => p.label)}</section>
      </div>`;
    return;
  }
  if (tab === 'audit') {
    box.innerHTML = items.length ? `<div class="card table-card overflow-x-auto"><table class="tbl"><thead><tr><th>الوقت</th><th>المشرف</th><th>العملية</th><th>التفاصيل</th></tr></thead><tbody>${items.map(a => `<tr>
      <td class="hint whitespace-nowrap">${new Date(a.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td><bdi>${esc(a.admin)}</bdi></td><td><span class="tag">${esc(a.action)}</span></td>
      <td>${a.name ? `<bdi>${esc(a.name)}</bdi>` : ''} <span class="hint">${esc(a.detail || '')}</span></td></tr>`).join('')}</tbody></table></div>${pager()}` : `<div class="card p-8 text-center mute">لا توجد عمليات تطابق البحث.</div>`;
    return;
  }
  if (tab === 'reviews') {
    box.innerHTML = items.length ? `<div class="space-y-3">${items.map(r => `
      <article class="card p-4">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0"><b><bdi>${esc(r.phone ? r.phone.name : 'هاتف محذوف')}</bdi></b> <span class="hint">· ${esc(r.name || 'مستخدم')} · ${fmtDate(r.createdAt)}</span></div></div>
        <p class="my-2">${esc(r.text)}</p>
        <button class="btn btn-ghost btn-sm" data-delrev="${r._id}">حذف التعليق</button>
      </article>`).join('')}${pager()}</div>` : `<div class="card p-8 text-center mute">لا توجد تعليقات تطابق البحث.</div>`;
    return;
  }
  if (tab === 'reports') {
    box.innerHTML = items.length ? `<div class="space-y-3">${items.map(r => `
      <article class="card p-4">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0"><b><bdi>${esc(r.phoneName)}</bdi></b> <span class="hint">· ${fmtDate(r.createdAt)}</span></div>
          <span class="tag ${r.status === 'resolved' ? 'ok' : 'warn'}">${r.status === 'resolved' ? 'تمت المراجعة' : 'جديد'}</span>
        </div>
        <p class="my-2"><b>${esc(r.label)}</b>: <bdi>${esc(r.value)}</bdi></p>
        <div class="flex gap-2">${r.status === 'pending' ? `<button class="btn btn-sm" data-report-resolve="${r._id}">تمت المراجعة</button>` : ''}<button class="btn btn-bad btn-sm" data-report-delete="${r._id}">حذف البلاغ</button></div>
      </article>`).join('')}${pager()}</div>` : `<div class="card p-8 text-center mute">لا توجد بلاغات تطابق البحث.</div>`;
    return;
  }
  if (tab === 'admins') {
    box.innerHTML = `<div class="card table-card overflow-x-auto"><table class="tbl"><thead><tr><th>اسم المشرف</th><th>الصلاحية</th><th>جلسات نشطة</th><th>تاريخ الإضافة</th><th></th></tr></thead>
      <tbody>${items.map(a => `<tr><td><bdi>${esc(a.username)}</bdi>${a.username === $('#u').value.trim().toLowerCase() ? ' <span class="tag">حسابك</span>' : ''}</td>
      <td><div class="flex gap-2"><select class="field role-select" id="adminRole_${a._id}" ${a.username === $('#u').value.trim().toLowerCase() ? 'disabled' : ''}><option value="owner" ${a.role === 'owner' ? 'selected' : ''}>مالك</option><option value="editor" ${a.role === 'editor' ? 'selected' : ''}>محرر</option></select><button class="btn btn-ghost btn-sm" data-admin-save="${a._id}" ${a.username === $('#u').value.trim().toLowerCase() ? 'disabled' : ''}>حفظ</button></div></td>
      <td>${a.activeSessions}</td><td class="hint">${fmtDate(a.createdAt)}</td><td><button class="btn btn-bad btn-sm" data-admin-delete="${a._id}" ${a.username === $('#u').value.trim().toLowerCase() ? 'disabled' : ''}>حذف</button></td></tr>`).join('')}</tbody></table></div>
      ${pager()}<button class="btn mt-3" data-admin-create>＋ إضافة مشرف</button>`;
    return;
  }
  if (tab === 'sessions') {
    box.innerHTML = items.length ? `<div class="card table-card overflow-x-auto"><table class="tbl"><thead><tr><th>المشرف</th><th>بدأت</th><th>تنتهي</th><th>الحالة</th><th></th></tr></thead><tbody>${items.map(s => `<tr>
      <td><bdi>${esc(s.admin ? s.admin.username : 'مشرف محذوف')}</bdi></td><td class="hint">${new Date(s.createdAt).toLocaleString('en-GB')}</td><td class="hint">${new Date(s.expiresAt).toLocaleString('en-GB')}</td>
      <td>${s.current ? '<span class="tag ok">هذه الجلسة</span>' : '<span class="tag">نشطة</span>'}</td><td><button class="btn btn-bad btn-sm" data-session-revoke="${s._id}">إنهاء</button></td></tr>`).join('')}</tbody></table></div>${pager()}` : `<div class="card p-8 text-center mute">لا توجد جلسات نشطة.</div>`;
    return;
  }

  const banner = staleOnly ? `<div class="flex items-center justify-between gap-3 mb-3"><span class="tag warn">عرض الهواتف التي تحتاج تحديثاً فقط</span><button class="btn btn-ghost btn-sm" data-stale-off>عرض الكل</button></div>` : '';
  if (!items.length) { box.innerHTML = banner + `<div class="card p-8 text-center mute">${q || staleOnly ? 'لا نتائج.' : 'لا توجد هواتف في هذه القائمة.'}</div>`; return; }
  const bulk = selected.size ? `<div class="bulk-bar"><b>محدد: ${selected.size}</b>
    ${tab !== 'approved' ? '<button class="btn btn-sm" data-bulk-action="accept">قبول المحدد</button>' : ''}
    ${tab !== 'rejected' ? '<button class="btn btn-ghost btn-sm" data-bulk-action="reject">رفض المحدد</button>' : ''}
    <button class="btn btn-bad btn-sm" data-bulk-action="delete">حذف المحدد</button>
    <button class="btn btn-ghost btn-sm" data-selection-clear>إلغاء التحديد</button></div>` : '';
  const allSelected = items.every(p => selected.has(p._id));
  box.innerHTML = banner + bulk + `<div class="card table-card overflow-x-auto"><table class="tbl">
    <thead><tr><th><input type="checkbox" aria-label="تحديد كل هواتف الصفحة" data-select-page ${allSelected ? 'checked' : ''}></th><th>الهاتف</th><th class="hidden md:table-cell">السعر</th><th class="hidden md:table-cell">السنة</th><th class="hidden lg:table-cell">أُرسل</th><th>الحالة</th><th></th></tr></thead>
    <tbody>${items.map(p => {
      const s = ST[p.status], m = missing(p), vf = p.evidence && p.evidence.length;
      return `<tr>
        <td><input type="checkbox" aria-label="تحديد ${esc(p.brand)} ${esc(p.name)}" data-select-phone="${p._id}" ${selected.has(p._id) ? 'checked' : ''}></td>
        <td><div class="font-medium"><bdi>${esc(p.brand)} ${esc(p.name)}</bdi></div>
          <div class="hint md:hidden"><span class="ltr">$${p.price}</span> · ${p.year}</div>
          ${m.length ? `<span class="tag warn mt-1">ينقصه ${m.length} حقول</span>` : ''}${vf ? ' <span class="tag ok mt-1">موثّق</span>' : ''}${p.status === 'approved' && isStale(p) ? ' <span class="tag warn mt-1">بيانات قديمة</span>' : ''}</td>
        <td class="hidden md:table-cell"><span class="ltr">$${p.price}</span></td>
        <td class="hidden md:table-cell">${p.year}</td>
        <td class="hidden lg:table-cell hint">${p.source === 'seed' ? 'أساسي' : fmtDate(p.createdAt)}</td>
        <td><span class="tag ${s[1]}">${s[0]}</span></td>
        <td><div class="flex gap-2 justify-end">
          ${p.status !== 'approved' ? `<button class="btn btn-sm" data-qa="${p._id}">قبول</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-edit="${p._id}">${p.status === 'approved' ? 'تعديل' : 'مراجعة'}</button></div></td></tr>`;
    }).join('')}</tbody></table></div>${pager()}`;
}

let searchTimer;
$('#q').addEventListener('input', e => {
  q = e.target.value; page = 1; selected.clear();
  clearTimeout(searchTimer); searchTimer = setTimeout(load, 250);
});
$('#phoneSort').addEventListener('change', e => { sort = e.target.value; page = 1; selected.clear(); load(); });

/* لوحة المراجعة والتعديل */
const sheet = html => { $('#sb').innerHTML = html; $('#sheet').classList.remove('hidden'); document.body.style.overflow = 'hidden'; $('#sb').scrollTop = 0; };
function close() { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; }

function edit(id) {
  const p = items.find(x => x._id === id); if (p) phoneSheet(p, false);
}
function addPhone() {
  phoneSheet({
    _id: 'new', brand: '', name: '', year: new Date().getFullYear(), price: '', priceAsOf: '',
    chip: '', ram: '', storage: '', battery: '', charging: '', weight: '', updateYears: '',
    screen: '', cameras: '', cpuScore: '', cameraScore: '', displayScore: '', evidence: [], buyLinks: [], status: 'pending'
  }, true);
}
function phoneSheet(p, isNew) {
  const id = p._id;
  const s = ST[p.status];
  const fields = GROUPS.map(([g, fs]) => `
    <section class="card p-4"><h3 class="font-bold mb-3">${g}</h3>
      <div class="grid grid-cols-2 gap-3">${fs.map(([k, l, t, x]) => {
        const v = p[k] == null ? '' : p[k], need = x === 'req' && v === '';
        return `<div class="${x === 'full' ? 'col-span-2' : ''}"><label class="lb" for="f_${k}">${l}${x === 'req' ? ' <b style="color:var(--bad)">*</b>' : ''}</label>
          <input id="f_${k}" class="field ${need ? 'bad' : ''}" type="${t}" ${t === 'number' ? 'step="any" inputmode="decimal" dir="ltr"' : ''} ${t === 'date' ? 'dir="ltr"' : ''} value="${esc(v)}"></div>`;
      }).join('')}</div></section>`).join('') + `
    <section class="card p-4"><h3 class="font-bold mb-1">المصادر (مطلوب مصدر واحد على الأقل)</h3>
      <p class="hint mb-3">سطر لكل مصدر بالصيغة: الحقل | الوصف | الرابط | التاريخ<br>الحقول: ${EV_FIELDS}</p>
      <textarea id="f_evidence" class="field code ${(p.evidence || []).length ? '' : 'bad'}" rows="6" placeholder="cpu | Geekbench 6 متعدد النوى 11259 ÷ 12000 | https://... | 2026-12-15">${esc(evText(p))}</textarea></section>
    <section class="card p-4"><h3 class="font-bold mb-1">روابط الشراء (اختياري، حتى 5)</h3>
      <p class="hint mb-3">سطر لكل رابط: المتجر | الرابط | 1 إن كان رابطاً تسويقياً بعمولة وإلا 0<br>الروابط التسويقية تُوسم للزائر تلقائياً.</p>
      <textarea id="f_buy" class="field code" rows="3" placeholder="اسم المتجر | https://... | 0">${esc(buyText(p))}</textarea></section>`;
  sheet(`
  <div class="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3" style="background:var(--bg)">
    <div class="min-w-0"><h2 class="h2 truncate">${isNew ? 'إضافة هاتف جديد' : `<bdi>${esc(p.brand)} ${esc(p.name)}</bdi>`}</h2>
      <div class="flex items-center gap-2 mt-1"><span class="tag ${s[1]}">${s[0]}</span>${!isNew ? `<span class="hint">${p.source === 'seed' ? 'هاتف أساسي' : 'أُرسل ' + fmtDate(p.createdAt)}</span>` : ''}</div></div>
    <button class="ib" data-close aria-label="إغلاق">✕</button></div>
  <div class="px-4 pb-10 space-y-4">
    ${!isNew && p.rejectReason ? `<div class="card p-3 hint">سبب الرفض: ${esc(p.rejectReason)}</div>` : ''}
    ${missing(p).length ? `<div class="card p-3 text-[14px]" style="background:var(--warn-bg);border-color:#fedf89;color:var(--warn)">لا يمكن القبول قبل ملء الحقول المعلّمة بـ * وإضافة مصدر واحد على الأقل.</div>` : ''}
    ${fields}
    <div class="grid grid-cols-2 gap-2">
      ${isNew ? `<button class="btn btn-ghost" data-create-phone="pending">إضافة قيد المراجعة</button><button class="btn" data-create-phone="approved">إضافة وقبول</button>` : `<button class="btn btn-ghost" data-save="${id}">حفظ</button>${p.status !== 'approved' ? `<button class="btn" data-approve="${id}">حفظ وقبول</button>` : ''}`}
    </div>
    ${!isNew && p.status !== 'rejected' ? `<section class="card p-4 space-y-3"><h3 class="font-bold">رفض الهاتف</h3>
      <input id="reason" class="field" type="text" maxlength="200" placeholder="سبب الرفض (اختياري)">
      <button class="btn btn-ghost w-full" data-reject="${id}">رفض</button></section>` : ''}
    ${!isNew && p.status === 'approved' ? `<section class="card p-4 space-y-2"><h3 class="font-bold">أصوات المستخدمين</h3>
      <p class="hint">${p.upCount || 0} تأييد · ${p.downCount || 0} عدم تأييد. صفّرها فقط عند الاشتباه بتلاعب.</p>
      <button class="btn btn-ghost w-full" data-reset-votes="${id}">تصفير الأصوات</button></section>` : ''}
    ${!isNew ? `<button class="btn btn-bad w-full" data-del="${id}">حذف نهائي</button>` : ''}
  </div>`);
}

function collect() {
  const o = {};
  for (const [, fs] of GROUPS) for (const [k, , t] of fs) { const v = $('#f_' + k).value.trim(); o[k] = t === 'number' ? (v === '' ? null : Number(v)) : (t === 'date' && v === '' ? null : v); }
  o.evidence = parseEvidence($('#f_evidence').value);
  o.buyLinks = parseBuy($('#f_buy').value);
  return o;
}
async function save(id) {
  try { await api.put(`/phones/${id}`, collect()); return true; } catch (e) { toast(errMsg(e), false); return false; }
}
async function run(fn, okMsg) {
  try { await fn(); close(); toast(okMsg); load(); } catch (e) { toast(errMsg(e), false); }
}

/* استيراد جماعي: مصفوفة JSON حتى 100 هاتف */
function importSheet() {
  sheet(`
  <div class="sticky top-0 z-10 flex items-center justify-between px-4 py-3" style="background:var(--bg)"><h2 class="h2">استيراد هواتف</h2><button class="ib" data-close aria-label="إغلاق">✕</button></div>
  <div class="px-4 pb-10 space-y-3">
    <p class="hint leading-7">ألصق مصفوفة JSON (حتى 100 هاتف) بنفس صيغة مثال الإرسال. تُحفظ "قيد المراجعة" إلا إذا فعّلت القبول المباشر، فيُقبل منها فقط ما اكتملت درجاته وتاريخ سعره ومصادره.</p>
    <label class="flex items-start gap-3 cursor-pointer"><input id="imp_approve" type="checkbox" class="mt-1.5" style="width:18px;height:18px;accent-color:var(--acc)"><span>قبول مباشر للهواتف المكتملة</span></label>
    <textarea id="imp_json" class="field code" rows="14" placeholder='[ { "brand": "...", "name": "...", ... } ]'></textarea>
    <p id="imp_out" class="hint" style="white-space:pre-line"></p>
    <button class="btn w-full" data-import-run>استيراد</button>
  </div>`);
}
function createAdminSheet() {
  sheet(`<div class="sticky top-0 z-10 flex items-center justify-between px-4 py-3" style="background:var(--bg)"><h2 class="h2">إضافة مشرف</h2><button class="ib" data-close aria-label="إغلاق">✕</button></div>
    <form id="adminCreateForm" class="px-4 pb-10 space-y-4">
      <div><label class="lb" for="newAdminUser">اسم المستخدم</label><input id="newAdminUser" class="field" dir="ltr" autocomplete="off" minlength="3" maxlength="24" required></div>
      <div><label class="lb" for="newAdminPassword">كلمة مرور مؤقتة</label><input id="newAdminPassword" class="field" type="password" dir="ltr" minlength="8" maxlength="64" required><p class="hint mt-1">8 أحرف على الأقل.</p></div>
      <div><label class="lb" for="newAdminRole">الصلاحية</label><select id="newAdminRole" class="field"><option value="editor">محرر — إدارة الهواتف والتعليقات</option><option value="owner">مالك — إدارة المشرفين والجلسات والتصدير</option></select></div>
      <p id="adminCreateError" class="hint" role="alert"></p><button class="btn w-full" type="submit">إنشاء الحساب</button>
    </form>`);
}

async function runImport() {
  const out = $('#imp_out'); out.style.color = 'var(--bad)';
  let phones;
  try { const j = JSON.parse($('#imp_json').value); phones = Array.isArray(j) ? j : j.phones; } catch { out.textContent = 'صيغة JSON غير صحيحة'; return; }
  try {
    const { data } = await api.post('/phones/import', { phones, approve: $('#imp_approve').checked });
    const bad = data.report.filter(r => !r.ok).map(r => `#${r.index + 1}: ${r.error}`);
    out.style.color = data.failed ? 'var(--warn)' : 'var(--ok)';
    out.textContent = `أُنشئ ${data.created} (مقبول مباشرة ${data.approved}) · فشل ${data.failed}` + (bad.length ? '\n' + bad.join('\n') : '');
    load();
  } catch (e) { out.textContent = errMsg(e); }
}

async function createPhone(status) {
  try {
    const { data } = await api.post(`/phones${status === 'approved' ? '?approve=1' : ''}`, collect());
    close(); selected.clear(); tab = data.status; staleOnly = false; page = 1; q = ''; $('#q').value = '';
    toast(data.status === 'approved' ? 'تمت إضافة الهاتف وقبوله' : 'تمت إضافة الهاتف إلى قائمة المراجعة');
    load();
  } catch (e) { toast(errMsg(e), false); }
}

async function bulkAction(action) {
  const ids = [...selected];
  if (!ids.length) return;
  const labels = { accept: 'قبول', reject: 'رفض', delete: 'حذف نهائي' };
  if (!await confirmBox(`${labels[action]} ${ids.length} هاتفاً محدداً؟${action === 'delete' ? ' سيُحذف معها التصويت والتعليقات ولا يمكن التراجع.' : ''}`, labels[action])) return;
  try {
    const { data } = await api.post('/phones/bulk', { action, ids });
    selected.clear();
    const errors = data.failed.map(x => `${x.id}: ${x.error}`);
    toast(`تم تنفيذ الإجراء على ${data.updated.length} هاتف${errors.length ? `، وتعذّر على ${errors.length}:\n${errors.join('\n')}` : ''}`, errors.length === 0);
    load();
  } catch (e) { toast(errMsg(e), false); }
}

async function exportPhones(format) {
  try {
    const status = format === 'json' ? 'all' : tab;
    const { data } = await api.get('/export/phones', { params: { format, status, q: format === 'csv' ? q : undefined, stale: format === 'csv' && staleOnly ? 1 : undefined }, responseType: 'blob' });
    const url = URL.createObjectURL(data), link = document.createElement('a');
    link.href = url; link.download = `phone-finder-${format === 'json' ? 'backup' : `phones-${status}`}-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(format === 'json' ? 'تم تنزيل النسخة الاحتياطية' : 'تم تنزيل ملف CSV');
  } catch (e) { toast(errMsg(e), false); }
}

document.addEventListener('click', async e => {
  const g = s => e.target.closest(s); let x;
  if (g('[data-close]')) return close();
  if (g('[data-logout]')) return logout();
  if (g('[data-import]')) return importSheet();
  if (g('[data-import-run]')) return runImport();
  if (g('[data-phone-create]')) return addPhone();
  if ((x = g('[data-create-phone]'))) return createPhone(x.dataset.createPhone);
  if ((x = g('[data-export]'))) return exportPhones(x.dataset.export);
  if ((x = g('[data-page]'))) { page = Number(x.dataset.page); return load(); }
  if ((x = g('[data-bulk-action]'))) return bulkAction(x.dataset.bulkAction);
  if (g('[data-selection-clear]')) { selected.clear(); return draw(); }
  if (g('[data-admin-create]')) return createAdminSheet();
  if ((x = g('[data-admin-save]'))) {
    try {
      await api.patch(`/admins/${x.dataset.adminSave}`, { role: $(`#adminRole_${x.dataset.adminSave}`).value });
      toast('تم تحديث صلاحية المشرف'); load();
    } catch (er) { toast(errMsg(er), false); }
    return;
  }
  if ((x = g('[data-admin-delete]'))) {
    if (await confirmBox('حذف حساب المشرف وإنهاء كل جلساته؟', 'حذف المشرف')) {
      try { await api.delete(`/admins/${x.dataset.adminDelete}`); toast('تم حذف حساب المشرف'); load(); }
      catch (er) { toast(errMsg(er), false); }
    }
    return;
  }
  if ((x = g('[data-session-revoke]'))) {
    if (await confirmBox('إنهاء جلسة المشرف المحددة؟', 'إنهاء الجلسة')) {
      try {
        const { data } = await api.delete(`/sessions/${x.dataset.sessionRevoke}`);
        if (data.current) { logout(); toast('تم إنهاء جلستك الحالية'); }
        else { toast('تم إنهاء الجلسة'); load(); }
      } catch (er) { toast(errMsg(er), false); }
    }
    return;
  }
  if (g('[data-stale]')) { tab = 'approved'; staleOnly = true; selected.clear(); page = 1; q = ''; $('#q').value = ''; return load(); }
  if (g('[data-stale-off]')) { staleOnly = false; page = 1; return load(); }
  if ((x = g('[data-tab]'))) { tab = x.dataset.tab; staleOnly = false; selected.clear(); page = 1; q = ''; $('#q').value = ''; return load(); }
  if ((x = g('[data-edit]'))) return edit(x.dataset.edit);
  if ((x = g('[data-qa]'))) {
    const id = x.dataset.qa, p = items.find(i => i._id === id);
    if (missing(p).length) { toast('أكمل الحقول الناقصة والمصادر أولاً', false); return edit(id); }
    selected.delete(id);
    return run(() => api.patch(`/phones/${id}/approve`), 'تم قبول الهاتف');
  }
  if ((x = g('[data-save]'))) { if (await save(x.dataset.save)) { selected.delete(x.dataset.save); toast('تم الحفظ'); load(); } return; }
  if ((x = g('[data-approve]'))) { const id = x.dataset.approve; if (await save(id)) { selected.delete(id); run(() => api.patch(`/phones/${id}/approve`), 'تم قبول الهاتف'); } return; }
  if ((x = g('[data-reject]'))) { const id = x.dataset.reject; selected.delete(id); return run(() => api.patch(`/phones/${id}/reject`, { reason: $('#reason').value }), 'تم رفض الهاتف'); }
  if ((x = g('[data-reset-votes]'))) { if (await confirmBox('تصفير كل أصوات هذا الهاتف؟ لا يمكن التراجع.', 'تصفير')) run(() => api.delete(`/phones/${x.dataset.resetVotes}/votes`), 'تم تصفير الأصوات'); return; }
  if ((x = g('[data-del]'))) { if (await confirmBox('حذف هذا الهاتف وكل تعليقاته نهائياً؟', 'حذف')) { selected.delete(x.dataset.del); run(() => api.delete(`/phones/${x.dataset.del}`), 'تم الحذف'); } return; }
  if ((x = g('[data-delrev]'))) { if (await confirmBox('حذف هذا التعليق؟', 'حذف')) { try { await api.delete(`/reviews/${x.dataset.delrev}`); toast('تم حذف التعليق'); load(); } catch (er) { toast(errMsg(er), false); } } }
  if ((x = g('[data-report-resolve]'))) {
    try { await api.patch(`/reports/${x.dataset.reportResolve}/resolve`); toast('تم تحديث حالة البلاغ'); load(); }
    catch (er) { toast(errMsg(er), false); }
    return;
  }
  if ((x = g('[data-report-delete]'))) {
    if (await confirmBox('حذف هذا البلاغ نهائياً؟', 'حذف البلاغ')) {
      try { await api.delete(`/reports/${x.dataset.reportDelete}`); toast('تم حذف البلاغ'); load(); }
      catch (er) { toast(errMsg(er), false); }
    }
  }
});
document.addEventListener('change', e => {
  if (e.target.matches('#analyticsDays')) {
    analyticsDays = Number(e.target.value) || 30;
    load();
    return;
  }
  const checkbox = e.target.closest('[data-select-phone]');
  if (checkbox) {
    if (checkbox.checked) selected.add(checkbox.dataset.selectPhone); else selected.delete(checkbox.dataset.selectPhone);
    draw(); return;
  }
  if (e.target.matches('[data-select-page]')) {
    items.forEach(p => e.target.checked ? selected.add(p._id) : selected.delete(p._id));
    draw();
  }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'adminCreateForm') {
    e.preventDefault();
    const error = $('#adminCreateError'); error.textContent = '';
    try {
      await api.post('/admins', { username: $('#newAdminUser').value, password: $('#newAdminPassword').value, role: $('#newAdminRole').value });
      close(); toast('تم إنشاء حساب المشرف'); load();
    } catch (er) { error.textContent = errMsg(er); }
    return;
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); } });

view();
