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

const TABS = [['pending', 'قيد المراجعة'], ['approved', 'المقبولة'], ['rejected', 'المرفوضة'], ['reviews', 'التعليقات'], ['audit', 'السجل']];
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
let tab = 'pending', items = [], counts = {}, q = '', staleOnly = false;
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
function logout() { sessionStorage.removeItem('tok'); close(); view(); }
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); $('#lerr').textContent = '';
  try {
    const { data } = await api.post('/login', { username: $('#u').value, password: $('#pw').value });
    sessionStorage.setItem('tok', data.token); $('#pw').value = ''; view();
  } catch (err) { $('#lerr').textContent = errMsg(err); }
});

/* التنقل والإحصاءات */
function chrome() {
  const nav = TABS.map(([k, l]) => `<button class="nav" data-tab="${k}" aria-current="${k === tab}"><span>${l}</span>${!['reviews', 'audit'].includes(k) ? `<b>${counts[k] || 0}</b>` : ''}</button>`).join('');
  $('#navSide').innerHTML = nav; $('#navTop').innerHTML = nav;
  $('#title').textContent = TABS.find(t => t[0] === tab)[1];
  const warn = counts.badScores ? `<div class="card p-4 col-span-full" style="border-color:var(--bad);background:var(--bad-bg)"><b style="color:var(--bad)">تنبيه:</b> ${counts.badScores} هاتفاً مقبولاً بدرجات خارج المدى 0 إلى 100 (غالباً بيانات قديمة بوحدة مختلفة). تُعامل كـ"لا بيانات" في الترتيب حتى تُصحَّح: عدّلها من هنا أو أعد تشغيل <span class="ltr">npm run seed</span>.</div>` : '';
  $('#stats').innerHTML = warn + ['pending', 'approved', 'rejected'].map(k =>
    `<button class="card stat text-start" data-tab="${k}"><span class="hint">${ST[k][0]}</span><b>${counts[k] || 0}</b></button>`).join('') +
    `<button class="card stat text-start" data-stale style="${counts.stale ? 'border-color:var(--warn)' : ''}"><span class="hint">تحتاج تحديثاً (أكثر من ${STALE_DAYS} يوماً)</span><b>${counts.stale || 0}</b></button>`;
}

async function load() {
  $('#list').innerHTML = `<div class="card p-6 text-center mute">جارٍ التحميل...</div>`;
  try {
    if (tab === 'reviews') { items = (await api.get('/reviews')).data.items; }
    else if (tab === 'audit') { items = (await api.get('/audit')).data.items; }
    else { const { data } = await api.get('/phones', { params: { status: tab } }); items = data.items; counts = data.counts; }
    chrome(); draw();
  } catch (e) { $('#list').innerHTML = `<div class="card p-6 text-center">${esc(errMsg(e))}</div>`; }
}

function draw() {
  const box = $('#list'), term = q.trim().toLowerCase();
  if (tab === 'audit') {
    box.innerHTML = items.length ? `<div class="card overflow-hidden"><table class="tbl"><thead><tr><th>الوقت</th><th>المشرف</th><th>العملية</th><th>التفاصيل</th></tr></thead><tbody>${items.map(a => `<tr>
      <td class="hint whitespace-nowrap">${new Date(a.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td><bdi>${esc(a.admin)}</bdi></td><td><span class="tag">${esc(a.action)}</span></td>
      <td>${a.name ? `<bdi>${esc(a.name)}</bdi>` : ''} <span class="hint">${esc(a.detail || '')}</span></td></tr>`).join('')}</tbody></table></div>` : `<div class="card p-8 text-center mute">لا توجد عمليات مسجّلة بعد.</div>`;
    return;
  }
  if (tab === 'reviews') {
    const l = items.filter(r => !term || `${r.name} ${r.text} ${r.phone ? r.phone.name : ''}`.toLowerCase().includes(term));
    box.innerHTML = l.length ? `<div class="space-y-3">${l.map(r => `
      <article class="card p-4">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0"><b><bdi>${esc(r.phone ? r.phone.name : 'هاتف محذوف')}</bdi></b> <span class="hint">· ${esc(r.name || 'مستخدم')} · ${fmtDate(r.createdAt)}</span></div></div>
        <p class="my-2">${esc(r.text)}</p>
        <button class="btn btn-ghost btn-sm" data-delrev="${r._id}">حذف التعليق</button>
      </article>`).join('')}</div>` : `<div class="card p-8 text-center mute">لا توجد تعليقات.</div>`;
    return;
  }
  const l = items.filter(p => (!term || `${p.brand} ${p.name}`.toLowerCase().includes(term)) && (!staleOnly || isStale(p)));
  const banner = staleOnly ? `<div class="flex items-center justify-between gap-3 mb-3"><span class="tag warn">عرض الهواتف التي تحتاج تحديثاً فقط</span><button class="btn btn-ghost btn-sm" data-stale-off>عرض الكل</button></div>` : '';
  if (!l.length) { box.innerHTML = banner + `<div class="card p-8 text-center mute">${term || staleOnly ? 'لا نتائج.' : 'لا توجد هواتف في هذه القائمة.'}</div>`; return; }
  box.innerHTML = banner + `<div class="card overflow-hidden"><table class="tbl">
    <thead><tr><th>الهاتف</th><th class="hidden md:table-cell">السعر</th><th class="hidden md:table-cell">السنة</th><th class="hidden lg:table-cell">أُرسل</th><th>الحالة</th><th></th></tr></thead>
    <tbody>${l.map(p => {
      const s = ST[p.status], m = missing(p), vf = p.evidence && p.evidence.length;
      return `<tr>
        <td><div class="font-medium"><bdi>${esc(p.brand)} ${esc(p.name)}</bdi></div>
          <div class="hint md:hidden"><span class="ltr">$${p.price}</span> · ${p.year}</div>
          ${m.length ? `<span class="tag warn mt-1">ينقصه ${m.length} حقول</span>` : ''}${vf ? ' <span class="tag ok mt-1">موثّق</span>' : ''}${p.status === 'approved' && isStale(p) ? ' <span class="tag warn mt-1">بيانات قديمة</span>' : ''}</td>
        <td class="hidden md:table-cell"><span class="ltr">$${p.price}</span></td>
        <td class="hidden md:table-cell">${p.year}</td>
        <td class="hidden lg:table-cell hint">${p.source === 'seed' ? 'أساسي' : fmtDate(p.createdAt)}</td>
        <td><span class="tag ${s[1]}">${s[0]}</span></td>
        <td><div class="flex gap-2 justify-end">
          ${p.status === 'pending' ? `<button class="btn btn-sm" data-qa="${p._id}">قبول</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-edit="${p._id}">${p.status === 'approved' ? 'تعديل' : 'مراجعة'}</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
}
$('#q').addEventListener('input', e => { q = e.target.value; draw(); });

/* لوحة المراجعة والتعديل */
const sheet = html => { $('#sb').innerHTML = html; $('#sheet').classList.remove('hidden'); document.body.style.overflow = 'hidden'; $('#sb').scrollTop = 0; };
function close() { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; }

function edit(id) {
  const p = items.find(x => x._id === id); if (!p) return;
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
    <div class="min-w-0"><h2 class="h2 truncate"><bdi>${esc(p.brand)} ${esc(p.name)}</bdi></h2>
      <div class="flex items-center gap-2 mt-1"><span class="tag ${s[1]}">${s[0]}</span><span class="hint">${p.source === 'seed' ? 'هاتف أساسي' : 'أُرسل ' + fmtDate(p.createdAt)}</span></div></div>
    <button class="ib" data-close aria-label="إغلاق">✕</button></div>
  <div class="px-4 pb-10 space-y-4">
    ${p.rejectReason ? `<div class="card p-3 hint">سبب الرفض: ${esc(p.rejectReason)}</div>` : ''}
    ${missing(p).length ? `<div class="card p-3 text-[14px]" style="background:var(--warn-bg);border-color:#fedf89;color:var(--warn)">لا يمكن القبول قبل ملء الحقول المعلّمة بـ * وإضافة مصدر واحد على الأقل.</div>` : ''}
    ${fields}
    <div class="grid grid-cols-2 gap-2">
      <button class="btn btn-ghost" data-save="${id}">حفظ</button>
      ${p.status !== 'approved' ? `<button class="btn" data-approve="${id}">حفظ وقبول</button>` : ''}
    </div>
    ${p.status !== 'rejected' ? `<section class="card p-4 space-y-3"><h3 class="font-bold">رفض الهاتف</h3>
      <input id="reason" class="field" type="text" maxlength="200" placeholder="سبب الرفض (اختياري)">
      <button class="btn btn-ghost w-full" data-reject="${id}">رفض</button></section>` : ''}
    ${p.status === 'approved' ? `<section class="card p-4 space-y-2"><h3 class="font-bold">أصوات المستخدمين</h3>
      <p class="hint">${p.upCount || 0} تأييد · ${p.downCount || 0} عدم تأييد. صفّرها فقط عند الاشتباه بتلاعب.</p>
      <button class="btn btn-ghost w-full" data-reset-votes="${id}">تصفير الأصوات</button></section>` : ''}
    <button class="btn btn-bad w-full" data-del="${id}">حذف نهائي</button>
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

document.addEventListener('click', async e => {
  const g = s => e.target.closest(s); let x;
  if (g('[data-close]')) return close();
  if (g('[data-logout]')) return logout();
  if (g('[data-import]')) return importSheet();
  if (g('[data-import-run]')) return runImport();
  if (g('[data-stale]')) { tab = 'approved'; staleOnly = true; q = ''; $('#q').value = ''; return load(); }
  if (g('[data-stale-off]')) { staleOnly = false; return draw(); }
  if ((x = g('[data-tab]'))) { tab = x.dataset.tab; staleOnly = false; q = ''; $('#q').value = ''; return load(); }
  if ((x = g('[data-edit]'))) return edit(x.dataset.edit);
  if ((x = g('[data-qa]'))) {
    const id = x.dataset.qa, p = items.find(i => i._id === id);
    if (missing(p).length) { toast('أكمل الحقول الناقصة والمصادر أولاً', false); return edit(id); }
    return run(() => api.patch(`/phones/${id}/approve`), 'تم قبول الهاتف');
  }
  if ((x = g('[data-save]'))) { if (await save(x.dataset.save)) { toast('تم الحفظ'); load(); } return; }
  if ((x = g('[data-approve]'))) { const id = x.dataset.approve; if (await save(id)) run(() => api.patch(`/phones/${id}/approve`), 'تم قبول الهاتف'); return; }
  if ((x = g('[data-reject]'))) { const id = x.dataset.reject; return run(() => api.patch(`/phones/${id}/reject`, { reason: $('#reason').value }), 'تم رفض الهاتف'); }
  if ((x = g('[data-reset-votes]'))) { if (await confirmBox('تصفير كل أصوات هذا الهاتف؟ لا يمكن التراجع.', 'تصفير')) run(() => api.delete(`/phones/${x.dataset.resetVotes}/votes`), 'تم تصفير الأصوات'); return; }
  if ((x = g('[data-del]'))) { if (await confirmBox('حذف هذا الهاتف وكل تعليقاته نهائياً؟', 'حذف')) run(() => api.delete(`/phones/${x.dataset.del}`), 'تم الحذف'); return; }
  if ((x = g('[data-delrev]'))) { if (await confirmBox('حذف هذا التعليق؟', 'حذف')) { try { await api.delete(`/reviews/${x.dataset.delrev}`); toast('تم حذف التعليق'); load(); } catch (er) { toast(errMsg(er), false); } } }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); } });

view();
