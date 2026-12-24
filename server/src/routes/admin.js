const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Phone, Review, Vote, Admin, AuditLog } = require('../models');
const { phoneSchema, submissionSchema } = require('../validation');
const { ah, validate, checkId, badScoreQuery } = require('../util');
const { loginLimiter } = require('../limits');
const { requireAdmin } = require('../auth');

router.param('id', checkId);

const missingFor = p => {
  const m = ['cpuScore', 'cameraScore', 'displayScore', 'priceAsOf'].filter(k => p[k] == null);
  if (!p.evidence || !p.evidence.length) m.push('evidence');
  return m;
};
const audit = (req, action, name = '', detail = '') => AuditLog.create({ admin: req.admin.u, action, name, detail }).catch(() => {});
// بيانات قديمة: آخر تاريخ موثّق (تاريخ السعر أو أي مصدر) أقدم من 90 يوماً أو غير موجود
const STALE_DAYS = 90;
const lastVerified = p => [p.priceAsOf, ...(p.evidence || []).map(e => e.asOf)].filter(Boolean).sort().pop();
const isStale = p => { const d = lastVerified(p); return !d || (Date.now() - new Date(d).getTime()) / 864e5 > STALE_DAYS; };
const DUMMY = bcrypt.hashSync('dummy-password', 10); // لتقليل الفرق الزمني عند اسم مستخدم غير موجود

router.post('/login', loginLimiter, ah(async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'أدخل اسم المستخدم وكلمة السر' });
  const a = await Admin.findOne({ username: username.trim().toLowerCase() });
  const ok = await bcrypt.compare(password, a ? a.passwordHash : DUMMY);
  if (!a || !ok) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const token = jwt.sign({ sub: String(a._id), u: a.username, role: 'admin' }, process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ token });
}));

router.use(requireAdmin);

const incomplete = p => {
  const m = ['cpuScore', 'cameraScore', 'displayScore', 'priceAsOf'].filter(k => p[k] == null);
  if (!p.evidence || !p.evidence.length) m.push('evidence');
  return m;
};

// استيراد حتى 100 هاتف دفعة واحدة. approve:true يقبل المكتمل منها مباشرة، وغير ذلك يبقى قيد المراجعة
router.post('/phones/import', ah(async (req, res) => {
  const list = req.body && req.body.phones;
  if (!Array.isArray(list) || !list.length || list.length > 100) return res.status(400).json({ error: 'أرسل مصفوفة phones من 1 إلى 100 هاتف' });
  const report = []; let created = 0, approved = 0;
  for (const [i, item] of list.entries()) {
    const r = submissionSchema.safeParse(item);
    if (!r.success) { report.push({ index: i, ok: false, error: r.error.issues.slice(0, 3).map(x => `${x.path.join('.')}: ${x.message}`).join(' | ') }); continue; }
    const ok = req.body.approve === true && incomplete(r.data).length === 0;
    try {
      await Phone.create({ ...r.data, status: ok ? 'approved' : 'pending', source: 'submission' });
      created++; if (ok) approved++;
      report.push({ index: i, ok: true, status: ok ? 'approved' : 'pending' });
    } catch (e) { report.push({ index: i, ok: false, error: e.code === 11000 ? 'مكرر (الشركة + الاسم + السنة)' : 'خطأ في الحفظ' }); }
  }
  audit(req, 'استيراد', '', `أُنشئ ${created} · مقبول ${approved} · فشل ${list.length - created}`);
  res.json({ created, approved, failed: list.length - created, report });
}));

router.get('/phones', ah(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const items = await Phone.find({ status }).sort({ createdAt: -1 }).lean();
  const names = ['pending', 'approved', 'rejected'];
  const counts = Object.fromEntries(await Promise.all(names.map(async k => [k, await Phone.countDocuments({ status: k })])));
  counts.badScores = await Phone.countDocuments(badScoreQuery);
  counts.stale = (await Phone.find({ status: 'approved' }).select('priceAsOf evidence').lean()).filter(isStale).length;
  res.json({ items, counts });
}));

// إضافة هاتف مباشرة من الأدمن أو من سكربت الاستيراد. مع ?approve=1 يُقبل فوراً إن اكتملت شروطه
router.post('/phones', validate(phoneSchema), ah(async (req, res) => {
  const p = new Phone({ ...req.body, source: 'admin', status: 'pending' });
  const missing = missingFor(p);
  if (req.query.approve === '1' && !missing.length) p.status = 'approved';
  await p.save();
  res.status(201).json({ id: String(p._id), status: p.status, missing });
}));

// تعديل البيانات (مع نفس التحقق المستخدم للطلبات)
router.put('/phones/:id', validate(phoneSchema), ah(async (req, res) => {
  const p = await Phone.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  p.set(req.body);
  await p.save();
  audit(req, 'تعديل', p.name);
  res.json(p);
}));

router.patch('/phones/:id/approve', ah(async (req, res) => {
  const p = await Phone.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  const missing = missingFor(p);
  if (missing.length) {
    return res.status(400).json({ error: 'incomplete', details: missing.map(f => ({ field: f, message: f === 'evidence' ? 'أضف مصدراً واحداً على الأقل' : 'مطلوب قبل القبول' })) });
  }
  p.status = 'approved';
  p.rejectReason = undefined;
  await p.save();
  audit(req, 'قبول', p.name);
  res.json(p);
}));

router.patch('/phones/:id/reject', ah(async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  const p = await Phone.findByIdAndUpdate(req.params.id, { status: 'rejected', rejectReason: reason }, { new: true });
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  audit(req, 'رفض', p.name, reason);
  res.json(p);
}));

router.delete('/phones/:id', ah(async (req, res) => {
  const p = await Phone.findByIdAndDelete(req.params.id);
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  await Review.deleteMany({ phone: p._id });
  await Vote.deleteMany({ phone: p._id });
  audit(req, 'حذف', p.name);
  res.json({ ok: true });
}));

router.get('/audit', ah(async (req, res) => res.json({ items: await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean() })));

// تصفير أصوات هاتف (عند الاشتباه بتلاعب)
router.delete('/phones/:id/votes', ah(async (req, res) => {
  const p = await Phone.findByIdAndUpdate(req.params.id, { upCount: 0, downCount: 0 }, { new: true });
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  await Vote.deleteMany({ phone: p._id });
  audit(req, 'تصفير الأصوات', p.name);
  res.json({ ok: true });
}));

router.get('/reviews', ah(async (req, res) => {
  const items = await Review.find().sort({ createdAt: -1 }).limit(100).populate('phone', 'name brand').lean();
  res.json({ items });
}));

router.delete('/reviews/:id', ah(async (req, res) => {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (r) audit(req, 'حذف تعليق', '', r.text.slice(0, 60));
  res.json({ ok: true });
}));

module.exports = router;
module.exports.isStale = isStale;
