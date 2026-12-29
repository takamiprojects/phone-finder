const router = require('express').Router();
const { Phone, Review, SpecReport, Vote, SiteSettings } = require('../../models');
const { submissionSchema, reviewSchema, specReportSchema, voteSchema } = require('./validators/phone.validator');
const { ah } = require('../../shared/utils/helpers/asyncHandler');
const { checkId } = require('../../shared/utils/validators/objectId');
const { validate } = require('../../middlewares/validation/validator');
const { optionalUser } = require('../../middlewares/auth');
const { submitLimiter, reviewLimiter, reportLimiter, voteLimiter } = require('../../middlewares/rateLimit');
const { CRITERIA, CRITERIA_LIST, parsePriorities, recommend, describe, applyFilters, SEGMENTS, upgradeReport, phoneAlternatives, searchPhones, SORTS } = require('./services/scoring.service');
const { loadApprovedPhones, identityOf, withVotes } = require('./controllers/phone.controller');
const phoneRepository = require('./repositories/phone.repository');
const { increment } = require('../analytics/services/analytics.service');

router.param('id', checkId);

router.get('/settings', ah(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'global' }).select('allowSubmissions').lean();
  res.json({ allowSubmissions: settings ? settings.allowSubmissions : true });
}));

router.get('/tiers', (req, res) => res.json(SEGMENTS.map(t => ({ key: t.key, name: t.name, label: t.label, max: Number.isFinite(t.max) ? t.max : null }))));
// هل يستحق الترقية؟  /upgrade?from=<id>&to=<id>
router.get('/upgrade', ah(async (req, res) => {
  const { from, to } = req.query;
  if (![from, to].every(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id))) return res.status(400).json({ error: 'معرّف غير صالح' });
  const all = await loadApprovedPhones();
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
  res.json(searchPhones(await loadApprovedPhones(), {
    q: String(req.query.q || '').slice(0, 60), brands, os,
    minRam: num('minRam', 64), minStorage: num('minStorage', 4096), minBattery: num('minBattery', 20000), minCharge: num('minCharge', 500),
    maxPrice: num('maxPrice', 100000), minYear: num('minYear', 2100),
    sort: SORTS.includes(req.query.sort === 'rating' ? 'approval' : req.query.sort) ? (req.query.sort === 'rating' ? 'approval' : req.query.sort) : 'newest',
    limit: parseInt(req.query.limit, 10) || 12, offset: parseInt(req.query.offset, 10) || 0
  }));
}));

router.get('/criteria', (req, res) => res.json(CRITERIA_LIST));
router.get('/brands', ah(async (req, res) => {
  const brands = await phoneRepository.findApprovedBrands();
  res.json(brands.sort());
}));
router.get('/phones', ah(async (req, res) => res.json(await loadApprovedPhones())));

// التوصية: /recommend?budget=500&priorities=camera:5,battery:3&verified=1
router.get('/recommend', ah(async (req, res) => {
  const budget = Number(req.query.budget);
  if (!(budget > 0 && budget <= 10000)) return res.status(400).json({ error: 'الميزانية رقم بين 1 و10000' });
  let priorities;
  try { priorities = parsePriorities(req.query.priorities); } catch (e) { return res.status(400).json({ error: e.message }); }
  const limit = Math.min(10, Math.max(1, parseInt(req.query.limit, 10) || 5));
  const brands = String(req.query.brands || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
  const os = ['ios', 'android'].includes(req.query.os) ? req.query.os : '';
  const out = recommend(applyFilters(await loadApprovedPhones(), { brands, os }), { budget, priorities, verifiedOnly: req.query.verified === '1', limit });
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

router.get('/phones/:id', optionalUser, ah(async (req, res) => {
  const allPhones = await loadApprovedPhones();
  const me = allPhones.find(x => x.id === req.params.id);
  if (!me) return res.status(404).json({ error: 'الهاتف غير موجود' });
  if (req.get('X-Analytics-Consent') === '1') {
    increment('view', me.id).catch(error => console.error('تعذّر تسجيل إحصائية مشاهدة الهاتف:', error));
  }
  const reviews = await Review.find({ phone: req.params.id }).sort({ createdAt: -1 }).limit(50).select('name text createdAt -_id').lean();
  const identity = identityOf(req);
  const mine = identity ? await Vote.findOne({ phone: req.params.id, voter: identity.voter }).lean() : null;
  const downs = await Vote.find({ phone: req.params.id, vote: -1, reason: { $exists: true } }).select('reason -_id').limit(5000).lean();
  const reasons = {}; downs.forEach(d => { reasons[d.reason] = (reasons[d.reason] || 0) + 1; });
  res.json({ ...me, alternatives: phoneAlternatives(me, allPhones), reviews, reasons, myVote: mine ? mine.vote : 0, myReason: (mine && mine.reason) || null });
}));

// الحسابات تستخدم بصمة ثابتة للحساب، بينما يحتفظ الزائر بهوية الجهاز.
// صوت واحد لكل حساب أو جهاز زائر لكل هاتف، ويمكن تغييره أو سحبه.
router.put('/phones/:id/vote', voteLimiter, optionalUser, validate(voteSchema), ah(async (req, res) => {
  const identity = identityOf(req);
  if (!identity) return res.status(400).json({ error: 'تعذّر تحديد الجهاز، حدّث الصفحة وأعد المحاولة' });
  const p = await Phone.findOne({ _id: req.params.id, status: 'approved' }).select('_id').lean();
  if (!p) return res.status(404).json({ error: 'الهاتف غير موجود' });
  const { vote, reason } = req.body;
  const prev = await Vote.findOne({ phone: p._id, voter: identity.voter });
  const prevV = prev ? prev.vote : 0;
  try {
    if (vote === 0) { if (prev) await Vote.deleteOne({ _id: prev._id }); }
    else if (prev) { prev.vote = vote; prev.reason = vote === -1 ? reason : undefined; await prev.save(); }
    else await Vote.create({ phone: p._id, ...identity, vote, reason: vote === -1 ? reason : undefined });
  } catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'حاول مرة أخرى' }); throw e; }
  const dUp = (vote === 1 ? 1 : 0) - (prevV === 1 ? 1 : 0), dDown = (vote === -1 ? 1 : 0) - (prevV === -1 ? 1 : 0);
  const upd = dUp || dDown ? await Phone.findByIdAndUpdate(p._id, { $inc: { upCount: dUp, downCount: dDown } }, { new: true }).lean() : await Phone.findById(p._id).lean();
  const { up, down, votes, approval, trust } = withVotes(upd);
  res.json({ up, down, votes, approval, trust, myVote: vote });
}));

// التعليق منفصل عن التصويت: واحد لكل حساب أو جهاز زائر لكل هاتف.
router.post('/phones/:id/reviews', reviewLimiter, optionalUser, (req, res, next) => {
  if (req.body && req.body.website) return res.status(201).json({ ok: true }); // حقل مصيدة للبوتات: يتجاهله البشر
  next();
}, validate(reviewSchema), ah(async (req, res) => {
  const identity = identityOf(req);
  if (!identity) return res.status(400).json({ error: 'تعذّر تحديد الجهاز، حدّث الصفحة وأعد المحاولة' });
  const p = await Phone.findOne({ _id: req.params.id, status: 'approved' }).select('_id').lean();
  if (!p) return res.status(404).json({ error: 'الهاتف غير موجود' });
  let review;
  try {
    review = await Review.create({
      phone: p._id,
      ...identity,
      ...req.body,
      ...(req.user ? { name: req.user.u } : {})
    });
  }
  catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'سبق أن كتبت تعليقاً على هذا الهاتف من هذا الحساب أو الجهاز' }); throw e; }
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
