const crypto = require('crypto');
const router = require('express').Router();
const { Phone, Review, SpecReport, Vote, SiteSettings } = require('../models');
const { submissionSchema, reviewSchema, specReportSchema, voteSchema, analyticsEventSchema } = require('../validation');
const { ah, validate, checkId } = require('../util');
const { submitLimiter, reviewLimiter, reportLimiter, voteLimiter } = require('../limits');
const { CRITERIA, CRITERIA_LIST, parsePriorities, recommend, describe, applyFilters, valuePicks, segmentOf, SEGMENTS, upgradeReport, phoneAlternatives, searchPhones, SORTS, trustScore, MIN_VOTES } = require('../scoring');
const { increment, recordEvent } = require('../analytics');

router.param('id', checkId);

router.get('/settings', ah(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'global' }).select('allowSubmissions').lean();
  res.json({ allowSubmissions: settings ? settings.allowSubmissions : true });
}));

// إحصاءات التأييد: النسبة تظهر بعد MIN_VOTES أصوات، والترتيب بالتقدير البايزي (trust)
const withVotes = p => {
  const { _id, key, rejectReason, source, __v, upCount, downCount, ...rest } = p;
  const up = upCount || 0, down = downCount || 0, votes = up + down;
  return { ...rest, id: String(_id), up, down, votes, approval: votes >= MIN_VOTES ? Math.round(up / votes * 100) : null, trust: trustScore(up, down) };
};

// يضيف الفئة السعرية وإطار القيمة مقابل السعر (null للهواتف العادية)
function annotate(list) {
  const picks = valuePicks(list);
  return list.map(p => ({ ...p, segment: segmentOf(p.price).label, valueTier: picks.get(p.id) || null }));
}

async function loadApproved() {
  return annotate((await Phone.find({ status: 'approved' }).lean()).map(withVotes));
}

router.get('/tiers', (req, res) => res.json(SEGMENTS.map(t => ({ key: t.key, name: t.name, label: t.label, max: Number.isFinite(t.max) ? t.max : null }))));
// هل يستحق الترقية؟  /upgrade?from=<id>&to=<id>
router.get('/upgrade', ah(async (req, res) => {
  const { from, to } = req.query;
  if (![from, to].every(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id))) return res.status(400).json({ error: 'معرّف غير صالح' });
  const all = await loadApproved();
  const a = all.find(p => p.id === from), b = all.find(p => p.id === to);
  if (!a || !b) return res.status(404).json({ error: 'أحد الهاتفين غير موجود' });
  const r = upgradeReport(a, b);
  const brief = p => ({ id: p.id, name: p.name, brand: p.brand, price: p.price, year: p.year });
  res.json({ from: brief(a), to: brief(b), ...r });
}));
// بحث وتصفّح: /search?q=pixel&brands=Google&sort=newest|value|price_asc...&minRam=8&minStorage=256&minBattery=5000&minCharge=30&maxPrice=700&limit=12&offset=0
router.get('/search', ah(async (req, res) => {
  const num = (k, max) => { const v = Number(req.query[k]); return Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0; };
  const brands = String(req.query.brands || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
  const os = ['ios', 'android'].includes(req.query.os) ? req.query.os : '';
  res.json(searchPhones(await loadApproved(), {
    q: String(req.query.q || '').slice(0, 60), brands, os,
    minRam: num('minRam', 64), minStorage: num('minStorage', 4096), minBattery: num('minBattery', 20000), minCharge: num('minCharge', 500),
    maxPrice: num('maxPrice', 100000), minYear: num('minYear', 2100),
    sort: SORTS.includes(req.query.sort === 'rating' ? 'approval' : req.query.sort) ? (req.query.sort === 'rating' ? 'approval' : req.query.sort) : 'newest',
    limit: parseInt(req.query.limit, 10) || 12, offset: parseInt(req.query.offset, 10) || 0
  }));
}));

router.get('/criteria', (req, res) => res.json(CRITERIA_LIST));
router.get('/brands', ah(async (req, res) => res.json((await Phone.distinct('brand', { status: 'approved' })).sort())));
router.get('/phones', ah(async (req, res) => res.json(await loadApproved())));

router.post('/analytics/events', (req, res, next) => {
  if (req.get('X-Analytics-Consent') !== '1') return res.status(204).end();
  const parsed = analyticsEventSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'بيانات الإحصاءات غير صالحة' });
  req.analyticsEvent = parsed.data;
  next();
}, ah(async (req, res) => {
  res.json(await recordEvent(req.analyticsEvent));
}));

// التوصية: /recommend?budget=500&priorities=camera:5,battery:3&verified=1
router.get('/recommend', ah(async (req, res) => {
  const budget = Number(req.query.budget);
  if (!(budget > 0 && budget <= 10000)) return res.status(400).json({ error: 'الميزانية رقم بين 1 و10000' });
  let priorities;
  try { priorities = parsePriorities(req.query.priorities); } catch (e) { return res.status(400).json({ error: e.message }); }
  const limit = Math.min(10, Math.max(1, parseInt(req.query.limit, 10) || 5));
  const brands = String(req.query.brands || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
  const os = ['ios', 'android'].includes(req.query.os) ? req.query.os : '';
  const out = recommend(applyFilters(await loadApproved(), { brands, os }), { budget, priorities, verifiedOnly: req.query.verified === '1', limit });
  res.json({
    total: out.total,
    results: out.results.map(r => ({
      phone: r.phone,
      match: Math.round(r.match * 100),
      confidence: r.confidence,
      parts: r.parts.map(x => ({ ...x, label: CRITERIA[x.key].label, detail: x.missing ? null : describe(r.phone, x.key) }))
    }))
  });
}));

router.get('/phones/:id', ah(async (req, res) => {
  const allPhones = await loadApproved();
  const me = allPhones.find(x => x.id === req.params.id);
  if (!me) return res.status(404).json({ error: 'الهاتف غير موجود' });
  if (req.get('X-Analytics-Consent') === '1') {
    increment('view', me.id).catch(error => console.error('تعذّر تسجيل إحصائية مشاهدة الهاتف:', error));
  }
  const reviews = await Review.find({ phone: req.params.id }).sort({ createdAt: -1 }).limit(50).select('name text createdAt -_id').lean();
  const voter = deviceOf(req);
  const mine = voter ? await Vote.findOne({ phone: req.params.id, voter }).lean() : null;
  const downs = await Vote.find({ phone: req.params.id, vote: -1, reason: { $exists: true } }).select('reason -_id').limit(5000).lean();
  const reasons = {}; downs.forEach(d => { reasons[d.reason] = (reasons[d.reason] || 0) + 1; });
  res.json({ ...me, alternatives: phoneAlternatives(me, allPhones), reviews, reasons, myVote: mine ? mine.vote : 0, myReason: (mine && mine.reason) || null });
}));

// بصمة الجهاز: معرّف عشوائي يولّده المتصفح ويحفظه محلياً (X-Device)، ولا نخزّن منه إلا بصمة HMAC.
// حماية خفيفة: لا تظلم المشتركين في عنوان IP واحد، لكنها تُتجاوز بمسح بيانات المتصفح. تصبح قوية بعد إضافة الحسابات.
const deviceOf = req => {
  const t = String(req.headers['x-device'] || '');
  return /^[a-f0-9]{32}$/.test(t) ? crypto.createHmac('sha256', process.env.JWT_SECRET).update('dev:' + t).digest('hex').slice(0, 32) : null;
};

// تأييد (1) أو عدم تأييد (-1) أو سحب الصوت (0). صوت واحد لكل جهاز لكل هاتف، ويمكن تغييره.
router.put('/phones/:id/vote', voteLimiter, validate(voteSchema), ah(async (req, res) => {
  const voter = deviceOf(req);
  if (!voter) return res.status(400).json({ error: 'تعذّر تحديد الجهاز، حدّث الصفحة وأعد المحاولة' });
  const p = await Phone.findOne({ _id: req.params.id, status: 'approved' }).select('_id').lean();
  if (!p) return res.status(404).json({ error: 'الهاتف غير موجود' });
  const { vote, reason } = req.body;
  const prev = await Vote.findOne({ phone: p._id, voter });
  const prevV = prev ? prev.vote : 0;
  try {
    if (vote === 0) { if (prev) await Vote.deleteOne({ _id: prev._id }); }
    else if (prev) { prev.vote = vote; prev.reason = vote === -1 ? reason : undefined; await prev.save(); }
    else await Vote.create({ phone: p._id, voter, vote, reason: vote === -1 ? reason : undefined });
  } catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'حاول مرة أخرى' }); throw e; }
  const dUp = (vote === 1 ? 1 : 0) - (prevV === 1 ? 1 : 0), dDown = (vote === -1 ? 1 : 0) - (prevV === -1 ? 1 : 0);
  const upd = dUp || dDown ? await Phone.findByIdAndUpdate(p._id, { $inc: { upCount: dUp, downCount: dDown } }, { new: true }).lean() : await Phone.findById(p._id).lean();
  const { up, down, votes, approval, trust } = withVotes(upd);
  res.json({ up, down, votes, approval, trust, myVote: vote });
}));

// تعليق نصي (اختياري ومنفصل عن التصويت): واحد لكل جهاز لكل هاتف
router.post('/phones/:id/reviews', reviewLimiter, (req, res, next) => {
  if (req.body && req.body.website) return res.status(201).json({ ok: true }); // حقل مصيدة للبوتات: يتجاهله البشر
  next();
}, validate(reviewSchema), ah(async (req, res) => {
  const voter = deviceOf(req);
  if (!voter) return res.status(400).json({ error: 'تعذّر تحديد الجهاز، حدّث الصفحة وأعد المحاولة' });
  const p = await Phone.findOne({ _id: req.params.id, status: 'approved' }).select('_id').lean();
  if (!p) return res.status(404).json({ error: 'الهاتف غير موجود' });
  let review;
  try { review = await Review.create({ phone: p._id, voter, ...req.body }); }
  catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'سبق أن كتبت تعليقاً على هذا الهاتف من هذا الجهاز' }); throw e; }
  res.status(201).json({ review: { name: review.name, text: review.text, createdAt: review.createdAt } });
}));

const SPEC_LABELS = {
  chip: 'المعالج',
  ram: 'الرام',
  storage: 'التخزين',
  battery: 'البطارية',
  charging: 'الشحن السلكي',
  screen: 'الشاشة',
  cameras: 'الكاميرات',
  weight: 'الوزن',
  updateYears: 'مدة التحديثات'
};

router.post('/phones/:id/reports', reportLimiter, validate(specReportSchema), ah(async (req, res) => {
  const phone = await Phone.findOne({ _id: req.params.id, status: 'approved' }).lean();
  if (!phone) return res.status(404).json({ error: 'الهاتف غير موجود' });
  const field = req.body.field;
  const report = await SpecReport.create({
    phone: phone._id,
    phoneName: `${phone.brand} ${phone.name}`,
    field,
    label: SPEC_LABELS[field],
    value: String(phone[field] == null ? 'غير محدد' : phone[field])
  });
  res.status(201).json({ id: String(report._id), message: 'شكراً لك، وصل بلاغك وسيراجعه الأدمن' });
}));

router.post('/submissions', submitLimiter, validate(submissionSchema), ah(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'global' }).select('allowSubmissions').lean();
  if (settings && !settings.allowSubmissions) return res.status(403).json({ error: 'اقتراح الهواتف متوقف حالياً من إدارة الموقع' });
  if (await Phone.countDocuments({ status: 'pending' }) >= 200) return res.status(503).json({ error: 'قائمة المراجعة ممتلئة حالياً، حاول لاحقاً' });
  const p = await Phone.create({ ...req.body, status: 'pending', source: 'submission' });
  res.status(201).json({ id: String(p._id), status: 'pending', message: 'تم استلام الهاتف وسيظهر بعد مراجعة الأدمن' });
}));

module.exports = router;
