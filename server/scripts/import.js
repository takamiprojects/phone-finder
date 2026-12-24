// استيراد هواتف من ملف JSON إلى سيرفر يعمل (محلي أو على الاستضافة)
// الاستخدام:
//   API_URL=https://api.example.com ADMIN_USER=admin ADMIN_PASS='...' node scripts/import.js data/batch.json [--approve]
// بدون --approve تُحفظ الهواتف "قيد المراجعة" لتراجعها في لوحة الأدمن. مع --approve تُقبل فوراً
// إن اكتملت شروطها (درجات المعالج والكاميرا والشاشة، تاريخ السعر، ومصدر واحد على الأقل).
const fs = require('fs');
const { API_URL, ADMIN_USER, ADMIN_PASS } = process.env;
const [file, ...flags] = process.argv.slice(2);
const approve = flags.includes('--approve');

async function call(method, path, body, token) {
  const r = await fetch(`${API_URL.replace(/\/$/, '')}/api${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

(async () => {
  if (!file || !API_URL || !ADMIN_USER || !ADMIN_PASS) {
    console.error("الاستخدام: API_URL=... ADMIN_USER=... ADMIN_PASS='...' node scripts/import.js data.json [--approve]");
    process.exit(1);
  }
  const list = [].concat(JSON.parse(fs.readFileSync(file, 'utf8')));
  const login = await call('POST', '/admin/login', { username: ADMIN_USER, password: ADMIN_PASS });
  if (login.status !== 200) { console.error('فشل الدخول:', login.data.error || login.status); process.exit(1); }
  const counts = { added: 0, approved: 0, duplicate: 0, invalid: 0 };
  for (const p of list) {
    const label = `${p.brand} ${p.name}`;
    const r = await call('POST', `/admin/phones${approve ? '?approve=1' : ''}`, p, login.data.token);
    if (r.status === 201) {
      counts.added++; if (r.data.status === 'approved') counts.approved++;
      console.log(`✓ ${label} → ${r.data.status}${r.data.missing.length ? ' (ينقصه: ' + r.data.missing.join(', ') + ')' : ''}`);
    } else if (r.status === 409) { counts.duplicate++; console.log(`= ${label} موجود مسبقاً`); }
    else { counts.invalid++; console.log(`✗ ${label}: ${(r.data.details || []).map(d => d.field + ': ' + d.message).join(' | ') || r.data.error}`); }
  }
  console.log('\nالنتيجة:', counts);
})().catch(e => { console.error(e.message); process.exit(1); });
