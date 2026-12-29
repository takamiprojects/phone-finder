const test = require('node:test');
const assert = require('node:assert');
const { recommend, parsePriorities, rawScore, applyFilters, valuePicks, segmentOf, upgradeReport, phoneAlternatives, searchPhones, trustScore } = require('../src/api/phones/services/scoring.service');
const { submissionSchema, reviewSchema, specReportSchema, voteSchema } = require('../src/api/phones/validators/phone.validator');
const example = require('../seed/example-submission.json');
const seed = require('../seed/phones.json');

const mk = (o = {}) => ({ brand: 'B', name: 'P', price: 400, chip: 'c', screen: 'x · y', cpuScore: 50, cameraScore: 50, displayScore: 50,
  storage: 128, ram: 8, battery: 5000, charging: 50, up: 0, down: 0, votes: 0, trust: null, approval: null, evidence: [], ...o });
const top = (ph, o) => recommend(ph, { budget: 1000, priorities: parsePriorities(o.p), ...o });

test('النسبة مطلقة: حذف الهواتف الأخرى أو تغيير الميزانية لا يغيّر نسبة الهاتف', () => {
  const a = mk({ name: 'A', cameraScore: 80 });
  const alone = top([a], { p: 'camera:5' }).results[0].match;
  const crowd = top([a, mk({ name: 'B', cameraScore: 99, price: 900 }), mk({ name: 'C', cameraScore: 10 })], { p: 'camera:5', budget: 500 }).results[0].match;
  assert.strictEqual(alone, crowd);
});

test('الأوزان: الأهمية الأعلى ترجّح الكفة', () => {
  const cam = mk({ name: 'cam', cameraScore: 100, battery: 3000 });
  const bat = mk({ name: 'bat', cameraScore: 40, battery: 7000 });
  assert.strictEqual(top([cam, bat], { p: 'camera:5,battery:1' }).results[0].phone.name, 'cam');
  assert.strictEqual(top([cam, bat], { p: 'camera:1,battery:5' }).results[0].phone.name, 'bat');
});

test('الميزانية سقف صارم', () => {
  const r = recommend([mk({ price: 600 }), mk({ name: 'ok', price: 300 })], { budget: 400, priorities: parsePriorities('cpu') });
  assert.deepStrictEqual(r.results.map(x => x.phone.name), ['ok']);
});

test('تعادل أقل من 2% يفوز فيه الأرخص', () => {
  const r = top([mk({ name: 'غالي', price: 800, cpuScore: 81 }), mk({ name: 'رخيص', price: 300, cpuScore: 80 })], { p: 'cpu:5' });
  assert.strictEqual(r.results[0].phone.name, 'رخيص');
});

test('البدائل تقارب الهاتف أو تتفوق عليه ضمن حد السعر، وتستبعد الضعيف جداً', () => {
  const target = mk({ id: 'target', price: 500, cpuScore: 60, cameraScore: 55, displayScore: 65 });
  const close = mk({ id: 'close', name: 'قريب', price: 500, cpuScore: 60, cameraScore: 55, displayScore: 65 });
  const better = mk({ id: 'better', name: 'أقوى', price: 575, cpuScore: 90, cameraScore: 85, displayScore: 90 });
  const cheaper = mk({ id: 'cheaper', name: 'أوفر', price: 450, cpuScore: 60, cameraScore: 55, displayScore: 65 });
  const weak = mk({ id: 'weak', price: 350, cpuScore: 10, cameraScore: 10, displayScore: 10 });
  const overBudget = mk({ id: 'over', price: 576, cpuScore: 100, cameraScore: 100, displayScore: 100 });
  const results = phoneAlternatives(target, [target, close, better, cheaper, weak, overBudget]);
  assert.deepStrictEqual(results.map(x => x.phone.id).sort(), ['better', 'cheaper', 'close']);
  assert.ok(results.every(x => x.phone.price <= target.price * 1.15));
});

test('القيمة مقابل السعر تكافئ الأوفر عند تقارب الجودة', () => {
  const r = top([mk({ name: 'غالي', price: 900 }), mk({ name: 'اقتصادي', price: 250 })], { p: 'value:5' });
  assert.strictEqual(r.results[0].phone.name, 'اقتصادي');
});

test('البيانات الناقصة تأخذ درجة محايدة وتُعلَّم ناقصة', () => {
  const p = mk({ weight: undefined });
  const row = top([p], { p: 'weight:3' }).results[0];
  assert.strictEqual(row.parts[0].missing, true);
  assert.strictEqual(row.match, 0.5);
});

test('التقدير غير الموثّق يُقرَّب نحو الحياد، والموثّق لا', () => {
  const est = rawScore(mk({ cameraScore: 100 }), 'camera');
  const ver = rawScore(mk({ cameraScore: 100, evidence: [{ field: 'camera', label: 'x', asOf: '2026-01-01' }] }), 'camera');
  assert.ok(est < 1 && ver === 1);
});

test('وضع الموثّق فقط يستبعد غير الموثّق', () => {
  const v = mk({ name: 'v', evidence: [{ field: 'cpu', label: 'x', asOf: '2026-01-01' }] });
  const r = top([v, mk({ name: 'u' })], { p: 'cpu', verifiedOnly: true });
  assert.deepStrictEqual(r.results.map(x => x.phone.name), ['v']);
});

test('الرام فوق 12GB والشحن فوق 100W بلا زيادة (تناقص العوائد)', () => {
  assert.strictEqual(rawScore(mk({ ram: 12 }), 'ram'), rawScore(mk({ ram: 24 }), 'ram'));
  assert.strictEqual(rawScore(mk({ charging: 100 }), 'charge'), rawScore(mk({ charging: 240 }), 'charge'));
});

test('تحليل الأولويات يرفض المدخلات الخاطئة', () => {
  assert.throws(() => parsePriorities('foo:3'));
  assert.throws(() => parsePriorities('cpu:9'));
  assert.throws(() => parsePriorities(''));
  assert.deepStrictEqual(parsePriorities('cpu,camera:5,cpu:2'), [{ key: 'cpu', weight: 3 }, { key: 'camera', weight: 5 }]);
});

test('التحقق: بيانات الأساس ومثال الإرسال صالحة، والروابط الخطرة مرفوضة', () => {
  assert.ok(seed.every(p => submissionSchema.safeParse(p).success));
  assert.ok(submissionSchema.safeParse(example).success);
  const bad = { ...example, evidence: [{ ...example.evidence[0], url: 'javascript:alert(1)' }] };
  assert.strictEqual(submissionSchema.safeParse(bad).success, false);
  assert.strictEqual(submissionSchema.safeParse({ ...example, name: '<b>x</b>' }).success, false);
  assert.strictEqual(reviewSchema.safeParse({ text: 'قصير' }).success, false);
});

test('بلاغ المواصفة يقبل حقلاً معروفاً فقط', () => {
  assert.strictEqual(specReportSchema.safeParse({ field: 'chip' }).success, true);
  assert.strictEqual(specReportSchema.safeParse({ field: 'screen' }).success, true);
  assert.strictEqual(specReportSchema.safeParse({ field: 'password' }).success, false);
  assert.strictEqual(specReportSchema.safeParse({ field: 'chip', value: 'forged' }).success, false);
});

test('درجة خارج 0-100 لا تُقصّ إلى 100% بل تُعدّ لا بيانات، فلا يفسد الترتيب', () => {
  assert.strictEqual(rawScore(mk({ cpuScore: 270 }), 'cpu'), null);
  assert.strictEqual(rawScore(mk({ cpuScore: -5 }), 'cpu'), null);
  const r = recommend([mk({ name: 'قديم', price: 120, cpuScore: 270 }), mk({ name: 'سليم', price: 400, cpuScore: 80 })], { budget: 1000, priorities: parsePriorities('cpu:5') });
  assert.strictEqual(r.results[0].phone.name, 'سليم');
  assert.strictEqual(r.results.find(x => x.phone.name === 'قديم').parts[0].missing, true);
});

test('الفلاتر: الشركة ونظام التشغيل', () => {
  const l = [mk({ brand: 'Apple', name: 'a' }), mk({ brand: 'Samsung', name: 's' }), mk({ brand: 'Google', name: 'g' })];
  assert.deepStrictEqual(applyFilters(l, { os: 'ios' }).map(p => p.name), ['a']);
  assert.deepStrictEqual(applyFilters(l, { os: 'android' }).map(p => p.name), ['s', 'g']);
  assert.deepStrictEqual(applyFilters(l, { brands: ['samsung', 'GOOGLE'] }).map(p => p.name), ['s', 'g']);
  assert.strictEqual(applyFilters(l, {}).length, 3);
});

test('روابط الشراء: يُقبل https فقط ويُرفض javascript', () => {
  const link = { store: 'متجر', url: 'https://shop.example.com/p?id=1', affiliate: true };
  assert.ok(submissionSchema.safeParse({ ...example, buyLinks: [link] }).success);
  assert.strictEqual(submissionSchema.safeParse({ ...example, buyLinks: [{ ...link, url: 'javascript:alert(1)' }] }).success, false);
});

test('إطار القيمة: الأفضل قيمة في كل فئة فقط، والعادي بلا إطار', () => {
  const good = { cpuScore: 90, cameraScore: 90, displayScore: 90, battery: 6500, charging: 100, ram: 12, storage: 512 };
  const weak = { cpuScore: 30, cameraScore: 30, displayScore: 30, battery: 4000, charging: 20, ram: 4, storage: 64 };
  const ph = [
    mk({ id: 'e1', price: 120, ...good }), mk({ id: 'e2', price: 140, ...weak }),     // اقتصادية: e1 يفوز
    mk({ id: 'f1', price: 1200, ...good }), mk({ id: 'f2', price: 1300, ...good }),   // رائدة: الأرخص بنفس الجودة يفوز
    mk({ id: 'm1', price: 500, ...good })                                             // فئة فيها هاتف واحد: بلا إطار
  ];
  const picks = valuePicks(ph);
  assert.strictEqual(picks.get('e1'), 'bronze');
  assert.strictEqual(picks.has('e2'), false);
  assert.strictEqual(picks.get('f1'), 'gold');
  assert.strictEqual(picks.has('f2'), false);
  assert.strictEqual(picks.has('m1'), false);
  assert.deepStrictEqual([100, 200, 300, 500, 700, 1000, 1500].map(p => segmentOf(p).key), ['bronze', 'silver', 'platinum', 'emerald', 'diamond', 'ruby', 'gold']);
  assert.strictEqual(segmentOf(150).key, 'bronze');
  assert.strictEqual(segmentOf(151).key, 'silver');
});

test('الترقية: متطابق لا يستحق، وقفزة كبيرة تستحق، والخسائر تُسجَّل', () => {
  const a = mk({ name: 'old' });
  assert.strictEqual(upgradeReport(a, mk({ name: 'same' })).verdict, 'skip');
  const big = upgradeReport(a, mk({ name: 'new', cpuScore: 95, cameraScore: 95, displayScore: 95, ram: 12, battery: 6500 }));
  assert.strictEqual(big.verdict, 'worth');
  assert.ok(big.gain >= 18 && big.rows.every(r => r.delta >= 0));
  const mixed = upgradeReport(mk({ cameraScore: 90, battery: 6500 }), mk({ cameraScore: 60, battery: 6500, cpuScore: 90 }));
  assert.ok(mixed.rows.find(r => r.key === 'camera').delta < 0);
  assert.strictEqual(upgradeReport(a, mk({ cpuScore: 58 })).verdict, 'skip'); // تحسّن صغير
  assert.strictEqual(upgradeReport(a, mk({ cpuScore: 90, cameraScore: 90 })).verdict, 'maybe'); // تحسّنان كبيران
});

test('بيانات قديمة: بلا تاريخ أو أقدم من 90 يوماً', () => {
  const { isStale } = require('../src/api/admin/services/admin.service');
  const d = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  assert.strictEqual(isStale({}), true);
  assert.strictEqual(isStale({ priceAsOf: d(120) }), true);
  assert.strictEqual(isStale({ priceAsOf: d(120), evidence: [{ field: 'cpu', asOf: d(10) }] }), false);
  assert.strictEqual(isStale({ priceAsOf: d(5) }), false);
});

test('البحث: كلمات الاسم، الشركة، الفلاتر، والترتيب (الأحدث، أفضل قيمة)', () => {
  const good = { cpuScore: 90, cameraScore: 90, displayScore: 90, battery: 6000, charging: 90, ram: 12, storage: 256 };
  const weak = { cpuScore: 30, cameraScore: 30, displayScore: 30, battery: 4000, charging: 20, ram: 6, storage: 128 };
  const ph = [
    mk({ id: '1', brand: 'Samsung', name: 'Galaxy S24', year: 2024, price: 700, ...good }),
    mk({ id: '2', brand: 'Samsung', name: 'Galaxy S25 Ultra', year: 2025, price: 1300, ...good }),
    mk({ id: '3', brand: 'Samsung', name: 'Galaxy A35 5G', year: 2024, price: 350, ...weak }),
    mk({ id: '4', brand: 'Google', name: 'Pixel 9a', year: 2025, price: 500, ...good })
  ];
  const names = r => r.items.map(p => p.name);
  assert.deepStrictEqual(names(searchPhones(ph, { brands: ['Samsung'], sort: 'newest' })), ['Galaxy S25 Ultra', 'Galaxy S24', 'Galaxy A35 5G']);
  assert.deepStrictEqual(names(searchPhones(ph, { q: 'galaxy s25' })), ['Galaxy S25 Ultra']);
  assert.deepStrictEqual(names(searchPhones(ph, { q: 'pixel9a' })), ['Pixel 9a']);
  assert.strictEqual(searchPhones(ph, { q: 'سامسونج' }).total, 0);
  assert.deepStrictEqual(names(searchPhones(ph, { brands: ['Samsung'], minRam: 12 })), ['Galaxy S25 Ultra', 'Galaxy S24']);
  assert.strictEqual(searchPhones(ph, { maxPrice: 600 }).total, 2);
  const best = searchPhones(ph, { brands: ['Samsung'], minRam: 12, sort: 'value' });
  assert.strictEqual(best.items[0].name, 'Galaxy S24');
  assert.ok(best.items[0].valueScore > best.items[1].valueScore);
  assert.strictEqual(searchPhones(ph, { sort: 'price_asc' }).items[0].name, 'Galaxy A35 5G');
  assert.strictEqual(searchPhones(ph, { limit: 2, offset: 2, sort: 'newest' }).items.length, 2);
});

test('التأييد البايزي: 900/1000 يفوق 5/5، وغياب الأصوات = 0.5، ولا يظهر قبل 5 أصوات، والاسم القديم rating يعمل', () => {
  assert.ok(trustScore(900, 100) > trustScore(5, 0));
  assert.strictEqual(trustScore(0, 0), null);
  assert.ok(trustScore(4, 1) > 0.5 && trustScore(1, 4) < 0.5);                       // لا يُظلم هاتف له تأييد أمام هاتف بلا أصوات
  assert.strictEqual(rawScore(mk({ up: 4, down: 0, votes: 4, trust: trustScore(4, 0) }), 'approval'), null);
  assert.ok(rawScore(mk({ up: 90, down: 10, votes: 100, trust: trustScore(90, 10) }), 'approval') > 0.8);
  assert.deepStrictEqual(parsePriorities('rating:4'), [{ key: 'approval', weight: 4 }]);
});

test('الترتيب بالتأييد: الثقة أهم من النسبة الخام', () => {
  const a = mk({ name: 'قليل', up: 5, down: 0, votes: 5, trust: trustScore(5, 0), approval: 100 });
  const b = mk({ name: 'كثير', up: 900, down: 100, votes: 1000, trust: trustScore(900, 100), approval: 90 });
  const c = mk({ name: 'جديد', up: 2, down: 0, votes: 2, trust: trustScore(2, 0), approval: null });
  assert.deepStrictEqual(searchPhones([a, b, c], { sort: 'approval' }).items.map(p => p.name), ['كثير', 'قليل', 'جديد']);
  const r = recommend([a, b], { budget: 1000, priorities: parsePriorities('approval:5') });
  assert.strictEqual(r.results[0].phone.name, 'كثير');
});

test('التحقق: التصويت وسببه', () => {
  assert.ok(voteSchema.safeParse({ vote: 1 }).success && voteSchema.safeParse({ vote: 0 }).success);
  assert.ok(voteSchema.safeParse({ vote: -1, reason: 'battery' }).success);
  assert.strictEqual(voteSchema.safeParse({ vote: 1, reason: 'battery' }).success, false);   // سبب مع تأييد
  assert.strictEqual(voteSchema.safeParse({ vote: -1, reason: 'x' }).success, false);
  assert.strictEqual(voteSchema.safeParse({ vote: 2 }).success, false);
});
