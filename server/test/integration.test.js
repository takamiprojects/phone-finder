// اختبار تكاملي ضد سيرفر يعمل فعلاً. لا يعمل إلا إذا ضبطت:
//   API_URL=http://localhost:4000 TEST_ADMIN_USER=... TEST_ADMIN_PASS=... npm test
// تنبيه: يضيف بيانات تجريبية (هاتف باسم "Integration Test Phone") إلى القاعدة المتصلة.
const test = require('node:test');
const assert = require('node:assert');
const { API_URL, TEST_ADMIN_USER, TEST_ADMIN_PASS } = process.env;
const skip = !API_URL || !TEST_ADMIN_USER;
const example = require('../seed/example-submission.json');

const call = async (method, path, body, token, extra = {}) => {
  const r = await fetch(API_URL + '/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};
const unique = `Integration Test Phone ${Date.now()}`;

test('تدفق كامل: إرسال → مراجعة → قبول → ظهور → توصية → تصويت وتعليق', { skip }, async () => {
  const before = (await call('GET', '/phones')).data.length;
  assert.ok(before >= 21);
  const listed = (await call('GET', '/phones')).data;
  assert.ok(listed.every(p => ['cpuScore', 'cameraScore', 'displayScore'].every(k => p[k] == null || (p[k] >= 0 && p[k] <= 100))), 'درجات خارج 0-100: شغّل npm run seed');
  const tiers = listed.filter(p => p.valueTier);
  assert.ok(tiers.length >= 3 && tiers.length <= 8);
  assert.ok(tiers.every(p => ['bronze', 'silver', 'platinum', 'emerald', 'diamond', 'ruby', 'gold'].includes(p.valueTier)));
  assert.ok(listed.some(p => !p.valueTier)); // الهواتف العادية بلا إطار
  const tl = (await call('GET', '/tiers')).data;
  assert.strictEqual(tl.length, 7);
  assert.deepStrictEqual([tl[0].max, tl[6].max], [150, null]);
  const one = (await call('GET', `/phones/${tiers[0].id}`)).data;
  assert.strictEqual(one.valueTier, tiers[0].valueTier);
  assert.ok(Array.isArray(one.alternatives) && one.alternatives.length <= 3);
  assert.ok(one.alternatives.every(x => x.phone.id !== one.id && x.phone.price <= one.price * 1.15));

  const rec = await call('GET', '/recommend?budget=500&priorities=camera:5,battery:3');
  assert.strictEqual(rec.status, 200);
  assert.ok(rec.data.results.length > 0 && rec.data.results.every(r => r.phone.price <= 500));
  assert.strictEqual((await call('GET', '/recommend?budget=500&priorities=foo:3')).status, 400);

  // إرسال هاتف ناقص التوثيق، ثم صالح
  const bad = await call('POST', '/submissions', { ...example, name: '<b>x</b>' });
  assert.strictEqual(bad.status, 400);
  const incomplete = await call('POST', '/submissions', { ...example, name: unique + ' A', evidence: [], cpuScore: null });
  assert.strictEqual(incomplete.status, 201);
  const ok = await call('POST', '/submissions', { ...example, name: unique });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await call('POST', '/submissions', { ...example, name: unique })).status, 409); // تكرار
  assert.strictEqual((await call('GET', '/phones')).data.length, before); // لم يظهر قبل القبول

  // الترقية
  const [pa, pb] = [listed.find(p => p.name === 'Redmi 13C'), listed.find(p => p.name === 'OnePlus 13')];
  const up = (await call('GET', `/upgrade?from=${pa.id}&to=${pb.id}`)).data;
  assert.ok(up.verdict === 'worth' && up.rows.length >= 5 && up.priceDiff > 0);
  assert.strictEqual((await call('GET', `/upgrade?from=bad&to=${pb.id}`)).status, 400);

  // البحث والتصفّح
  const sNew = (await call('GET', '/search?brands=Samsung&sort=newest&limit=10')).data;
  assert.ok(sNew.total >= 3 && sNew.items.every(p => p.brand === 'Samsung'));
  assert.ok(sNew.items.every((p, i, a) => i === 0 || a[i - 1].year >= p.year));
  assert.strictEqual((await call('GET', '/search?q=pixel%209a')).data.items[0].name, 'Pixel 9a');
  const sVal = (await call('GET', '/search?brands=Xiaomi&minRam=8&minBattery=5000&sort=value&limit=10')).data;
  assert.ok(sVal.items.length > 0 && sVal.items.every(p => p.ram >= 8 && p.battery >= 5000));
  assert.ok(sVal.items.every((p, i, a) => i === 0 || a[i - 1].valueScore >= p.valueScore));
  const pg = (await call('GET', '/search?sort=price_asc&limit=5&offset=5')).data;
  assert.ok(pg.items.length === 5 && pg.total >= 21);

  // الفلاتر والشركات
  const brands = (await call('GET', '/brands')).data;
  assert.ok(brands.includes('Samsung') && brands.includes('Apple'));
  const ios = (await call('GET', '/recommend?budget=1500&priorities=cpu:3&os=ios&limit=10')).data.results;
  assert.ok(ios.length > 0 && ios.every(r => r.phone.brand === 'Apple'));
  const and = (await call('GET', '/recommend?budget=1500&priorities=cpu:3&os=android&limit=10')).data.results;
  assert.ok(and.length > 0 && and.every(r => r.phone.brand !== 'Apple'));
  const sam = (await call('GET', '/recommend?budget=1500&priorities=cpu:3&brands=Samsung&limit=10')).data.results;
  assert.ok(sam.length > 0 && sam.every(r => r.phone.brand === 'Samsung'));

  // الأدمن
  assert.strictEqual((await call('GET', '/admin/phones')).status, 401);
  assert.strictEqual((await call('POST', '/admin/login', { username: TEST_ADMIN_USER, password: 'wrong-password' })).status, 401);
  const { data: { token } } = await call('POST', '/admin/login', { username: TEST_ADMIN_USER, password: TEST_ADMIN_PASS });
  assert.ok(token);
  const pending = (await call('GET', '/admin/phones?status=pending', null, token)).data.items;
  const mine = pending.find(p => p.name === unique), inc = pending.find(p => p.name === unique + ' A');
  assert.ok(mine && inc);
  const refuse = await call('PATCH', `/admin/phones/${inc._id}/approve`, null, token);
  assert.strictEqual(refuse.status, 400); // ينقصه درجات ومصادر
  assert.ok(refuse.data.details.some(d => d.field === 'evidence'));
  assert.strictEqual((await call('PATCH', `/admin/phones/${mine._id}/approve`, null, token)).status, 200);
  assert.strictEqual((await call('GET', '/phones')).data.length, before + 1);

  // بلاغ عن مواصفة: يرسل الزائر الحقل فقط، وتظهر القيمة الحالية للأدمن
  assert.strictEqual((await call('POST', `/phones/${mine._id}/reports`, { field: 'unknown' })).status, 400);
  const report = await call('POST', `/phones/${mine._id}/reports`, { field: 'chip' });
  assert.strictEqual(report.status, 201);
  const reports = await call('GET', `/admin/reports?q=${encodeURIComponent(unique)}`, null, token);
  const chipReport = reports.data.items.find(r => r._id === report.data.id);
  assert.deepStrictEqual([chipReport.label, chipReport.value, chipReport.status], ['المعالج', example.chip, 'pending']);
  assert.strictEqual((await call('PATCH', `/admin/reports/${report.data.id}/resolve`, null, token)).data.status, 'resolved');
  assert.strictEqual((await call('DELETE', `/admin/reports/${report.data.id}`, null, token)).status, 200);

  // الأصوات: جهاز واحد = صوت واحد قابل للتغيير والسحب، والنسبة بعد 5 أصوات
  const id = mine._id;
  const H = n => ({ 'X-Device': n.toString(16).padStart(32, '0') });
  const vote = (n, body) => call('PUT', `/phones/${id}/vote`, body, null, H(n));
  assert.strictEqual((await call('PUT', `/phones/${id}/vote`, { vote: 1 })).status, 400);       // بلا معرّف جهاز
  assert.strictEqual((await vote(1, { vote: 5 })).status, 400);
  assert.strictEqual((await vote(3, { vote: 1, reason: 'battery' })).status, 400);              // سبب مع تأييد
  const v1 = await vote(1, { vote: 1 });
  assert.deepStrictEqual([v1.status, v1.data.up, v1.data.down, v1.data.myVote, v1.data.approval], [200, 1, 0, 1, null]);
  assert.strictEqual((await vote(1, { vote: 1 })).data.up, 1);                                   // التكرار لا يضاعف
  const v2 = await vote(2, { vote: -1, reason: 'battery' });
  assert.deepStrictEqual([v2.data.up, v2.data.down], [1, 1]);
  const sw = await vote(1, { vote: -1 });                                                        // تغيير من تأييد إلى عدم تأييد
  assert.deepStrictEqual([sw.data.up, sw.data.down, sw.data.myVote], [0, 2, -1]);
  const rm = await vote(1, { vote: 0 });                                                         // سحب الصوت
  assert.deepStrictEqual([rm.data.up, rm.data.down, rm.data.myVote], [0, 1, 0]);
  for (const n of [3, 4, 5, 6]) await vote(n, { vote: 1 });
  const full = (await call('GET', `/phones/${id}`, null, null, H(3))).data;
  assert.deepStrictEqual([full.up, full.down, full.votes, full.approval, full.myVote], [4, 1, 5, 80, 1]);
  assert.ok(full.trust > 0.5 && full.trust < 0.8 && !('rating' in full) && !('ratingCount' in full));
  assert.deepStrictEqual(full.reasons, { battery: 1 });
  assert.strictEqual((await call('GET', `/phones/${id}`)).data.myVote, 0);                      // بلا جهاز: لا صوت
  const recA = (await call('GET', '/recommend?budget=1500&priorities=approval:5&brands=Samsung&limit=10')).data.results.find(r => r.phone.id === id);
  assert.ok(recA && !recA.parts[0].missing && recA.parts[0].verified);
  assert.strictEqual((await call('GET', '/recommend?budget=1500&priorities=rating:5')).status, 200); // الاسم القديم
  const found = (await call('GET', `/search?q=${encodeURIComponent(unique)}&sort=approval`)).data.items[0];
  assert.deepStrictEqual([found.id, found.approval], [id, 80]);

  // التعليقات: نصية منفصلة عن التصويت، واحد لكل جهاز، وفخ للبوتات
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'قصير' }, null, H(1))).status, 400);
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'تعليق جيد بما يكفي' })).status, 400);   // بلا جهاز
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'تجربة ممتازة جداً مع الهاتف', website: 'spam' }, null, H(1))).status, 201);
  assert.strictEqual((await call('GET', `/phones/${id}`)).data.reviews.length, 0);               // الفخ لم يحفظ شيئاً
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'تجربة ممتازة جداً مع الهاتف' }, null, H(1))).status, 201);
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'تعليق ثانٍ من نفس الجهاز هنا' }, null, H(1))).status, 409);

  // الاستيراد الجماعي: يتطلب دخولاً، ويقبل المكتمل فقط عند approve:true
  const imp = { phones: [{ ...example, name: unique + ' I1' }, { ...example, name: unique + ' I2', evidence: [] }, { brand: 'x' }], approve: true };
  assert.strictEqual((await call('POST', '/admin/phones/import', imp)).status, 401);
  const rep = (await call('POST', '/admin/phones/import', imp, token)).data;
  assert.deepStrictEqual([rep.created, rep.approved, rep.failed], [2, 1, 1]);
  const all = (await call('GET', '/admin/phones?status=approved', null, token)).data.items.concat((await call('GET', '/admin/phones?status=pending', null, token)).data.items);
  for (const ph of all.filter(x => x.name.startsWith(unique + ' I'))) await call('DELETE', `/admin/phones/${ph._id}`, null, token);

  // عدّاد البيانات القديمة
  const cnt = (await call('GET', '/admin/phones?status=approved', null, token)).data.counts;
  assert.ok(cnt.stale >= 21);

  // سجل العمليات
  const log = (await call('GET', '/admin/audit', null, token)).data.items;
  assert.ok(log.some(x => x.action === 'قبول') && log.some(x => x.action === 'استيراد'));

  // الأدمن: حذف تعليق يسمح بتعليق جديد، وتصفير الأصوات عند الاشتباه بتلاعب
  const revs = (await call('GET', '/admin/reviews', null, token)).data.items;
  const rev = revs.find(r => r.phone && String(r.phone._id) === id);
  assert.ok(rev);
  assert.strictEqual((await call('DELETE', `/admin/reviews/${rev._id}`, null, token)).status, 200);
  assert.strictEqual((await call('POST', `/phones/${id}/reviews`, { text: 'تعليق جديد بعد حذف القديم' }, null, H(1))).status, 201);
  assert.strictEqual((await call('DELETE', `/admin/phones/${id}/votes`)).status, 401);
  assert.strictEqual((await call('DELETE', `/admin/phones/${id}/votes`, null, token)).status, 200);
  const z = (await call('GET', `/phones/${id}`, null, null, H(3))).data;
  assert.deepStrictEqual([z.up, z.down, z.votes, z.myVote], [0, 0, 0, 0]);
  assert.ok((await call('GET', '/admin/audit', null, token)).data.items.some(x => x.action === 'تصفير الأصوات'));

  // تنظيف
  assert.strictEqual((await call('DELETE', `/admin/phones/${id}`, null, token)).status, 200);
  await call('DELETE', `/admin/phones/${inc._id}`, null, token);
});
