const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const z = require('zod');
const { Phone, Review, SpecReport, Feedback, Vote, Admin, AdminSession, AuditLog, SiteSettings, User, PriceWatch, PhonePriceHistory } = require('../models');
const { phoneSchema, submissionSchema, accountSchema } = require('../validation');
const { ah, validate, checkId, badScoreQuery } = require('../util');
const { loginLimiter } = require('../limits');
const { requireAdmin, requireOwner } = require('../auth');
const { pagination, searchRegex, csvCell } = require('../admin-tools');
const { summary: analyticsSummary } = require('../analytics');
const { notifyNewPhones, notifyPriceDrop, notifyPriceTarget, tryNotify } = require('../notifications');
const { tryRecordPhonePrice } = require('../price-history');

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
const adminCreateSchema = accountSchema.extend({ role: z.enum(['owner', 'editor']) });
const adminRoleSchema = z.object({ role: z.enum(['owner', 'editor']) });
const siteSettingsSchema = z.object({ allowSubmissions: z.boolean() }).strict();
const supporterStatusSchema = z.object({ active: z.boolean() }).strict();

router.post('/login', loginLimiter, ah(async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'أدخل اسم المستخدم وكلمة السر' });
  const a = await Admin.findOne({ username: username.trim().toLowerCase() });
  const ok = await bcrypt.compare(password, a ? a.passwordHash : DUMMY);
  if (!a || !ok) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const sid = crypto.randomBytes(32).toString('hex');
  const role = a.role || 'owner';
  const token = jwt.sign({ sub: String(a._id), u: a.username, role, sid }, process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  const claims = jwt.decode(token);
  const session = await AdminSession.create({ admin: a._id, tokenId: sid, expiresAt: new Date(claims.exp * 1000) });
  res.json({ token, username: a.username, role, sessionId: String(session._id) });
}));

router.use(requireAdmin);

router.get('/settings', requireOwner, ah(async (req, res) => {
  const settings = await SiteSettings.findOne({ key: 'global' }).select('allowSubmissions').lean();
  res.json({ allowSubmissions: settings ? settings.allowSubmissions : true });
}));

router.patch('/settings', requireOwner, validate(siteSettingsSchema), ah(async (req, res) => {
  const settings = await SiteSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: { allowSubmissions: req.body.allowSubmissions } },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  ).select('allowSubmissions').lean();
  audit(req, 'إعداد الموقع', '', settings.allowSubmissions ? 'تفعيل اقتراح الهواتف' : 'إيقاف اقتراح الهواتف');
  res.json({ allowSubmissions: settings.allowSubmissions });
}));

const incomplete = p => {
  const m = ['cpuScore', 'cameraScore', 'displayScore', 'priceAsOf'].filter(k => p[k] == null);
  if (!p.evidence || !p.evidence.length) m.push('evidence');
  return m;
};

// استيراد حتى 100 هاتف دفعة واحدة. approve:true يقبل المكتمل منها مباشرة، وغير ذلك يبقى قيد المراجعة
router.post('/phones/import', ah(async (req, res) => {
  const list = req.body && req.body.phones;
  if (!Array.isArray(list) || !list.length || list.length > 100) return res.status(400).json({ error: 'أرسل مصفوفة phones من 1 إلى 100 هاتف' });
  const report = [], approvedPhones = []; let created = 0, approved = 0;
  for (const [i, item] of list.entries()) {
    const r = submissionSchema.safeParse(item);
    if (!r.success) { report.push({ index: i, ok: false, error: r.error.issues.slice(0, 3).map(x => `${x.path.join('.')}: ${x.message}`).join(' | ') }); continue; }
    const ok = req.body.approve === true && incomplete(r.data).length === 0;
    try {
      const phone = await Phone.create({ ...r.data, status: ok ? 'approved' : 'pending', source: 'submission' });
      created++; if (ok) approved++;
      if (ok) approvedPhones.push(phone);
      report.push({ index: i, ok: true, status: ok ? 'approved' : 'pending' });
    } catch (e) { report.push({ index: i, ok: false, error: e.code === 11000 ? 'مكرر (الشركة + الاسم + السنة)' : 'خطأ في الحفظ' }); }
  }
  audit(req, 'استيراد', '', `أُنشئ ${created} · مقبول ${approved} · فشل ${list.length - created}`);
  const historyWarnings = await Promise.all(approvedPhones.map(phone => tryRecordPhonePrice(phone)));
  const historyWarning = historyWarnings.filter(Boolean).join(' ');
  const notificationWarning = approvedPhones.length
    ? await tryNotify(() => notifyNewPhones(approvedPhones))
    : '';
  res.json({ created, approved, failed: list.length - created, report, notificationWarning: [historyWarning, notificationWarning].filter(Boolean).join(' ') });
}));

router.get('/phones', ah(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const search = searchRegex(req.query.q);
  const clauses = [{ status }];
  if (search) clauses.push({ $or: [{ brand: search }, { name: search }] });
  if (req.query.stale === '1') {
    const cutoff = new Date(Date.now() - STALE_DAYS * 864e5).toISOString().slice(0, 10);
    clauses.push({ $or: [{ priceAsOf: { $lt: cutoff } }, { priceAsOf: null }] });
    clauses.push({ evidence: { $not: { $elemMatch: { asOf: { $gte: cutoff } } } } });
  }
  const filter = { $and: clauses };
  const total = await Phone.countDocuments(filter);
  const pager = pagination(req.query);
  const pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const sortBy = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    name: { brand: 1, name: 1 },
    priceAsc: { price: 1, createdAt: -1 },
    priceDesc: { price: -1, createdAt: -1 }
  }[req.query.sort] || { createdAt: -1 };
  const items = await Phone.find(filter).sort(sortBy).skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  const names = ['pending', 'approved', 'rejected'];
  const counts = Object.fromEntries(await Promise.all(names.map(async k => [k, await Phone.countDocuments({ status: k })])));
  counts.reports = await SpecReport.countDocuments({ status: 'pending' });
  counts.badScores = await Phone.countDocuments(badScoreQuery);
  counts.stale = (await Phone.find({ status: 'approved' }).select('priceAsOf evidence').lean()).filter(isStale).length;
  res.json({ items, counts, page, pageSize: pager.pageSize, pages, total });
}));

// إضافة هاتف مباشرة من الأدمن أو من سكربت الاستيراد. مع ?approve=1 يُقبل فوراً إن اكتملت شروطه
router.post('/phones', validate(phoneSchema), ah(async (req, res) => {
  const p = new Phone({ ...req.body, source: 'admin', status: 'pending' });
  const missing = missingFor(p);
  if (req.query.approve === '1' && !missing.length) p.status = 'approved';
  await p.save();
  const historyWarning = p.status === 'approved' ? await tryRecordPhonePrice(p) : '';
  const notificationWarning = p.status === 'approved'
    ? await tryNotify(() => notifyNewPhones([p]))
    : '';
  res.status(201).json({ id: String(p._id), status: p.status, missing, notificationWarning: [historyWarning, notificationWarning].filter(Boolean).join(' ') });
}));

// تعديل البيانات (مع نفس التحقق المستخدم للطلبات)
router.put('/phones/:id', validate(phoneSchema), ah(async (req, res) => {
  const p = await Phone.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  const oldPrice = p.price;
  const wasApproved = p.status === 'approved';
  p.set(req.body);
  await p.save();
  audit(req, 'تعديل', p.name);
  const historyWarning = wasApproved && p.price !== oldPrice ? await tryRecordPhonePrice(p) : '';
  const notificationWarning = wasApproved && p.price < oldPrice
    ? await tryNotify(async () => {
      await notifyPriceDrop(p, oldPrice);
      await notifyPriceTarget(p, oldPrice);
    })
    : '';
  res.json({ ...p.toObject(), notificationWarning: [historyWarning, notificationWarning].filter(Boolean).join(' ') });
}));

router.patch('/phones/:id/approve', ah(async (req, res) => {
  const p = await Phone.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  const newlyApproved = p.status !== 'approved';
  const missing = missingFor(p);
  if (missing.length) {
    return res.status(400).json({ error: 'incomplete', details: missing.map(f => ({ field: f, message: f === 'evidence' ? 'أضف مصدراً واحداً على الأقل' : 'مطلوب قبل القبول' })) });
  }
  p.status = 'approved';
  p.rejectReason = undefined;
  await p.save();
  audit(req, 'قبول', p.name);
  const historyWarning = newlyApproved ? await tryRecordPhonePrice(p) : '';
  const notificationWarning = newlyApproved
    ? await tryNotify(() => notifyNewPhones([p]))
    : '';
  res.json({ ...p.toObject(), notificationWarning: [historyWarning, notificationWarning].filter(Boolean).join(' ') });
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
  await Promise.all([PriceWatch.deleteMany({ phone: p._id }), PhonePriceHistory.deleteMany({ phone: p._id })]);
  audit(req, 'حذف', p.name);
  res.json({ ok: true });
}));

router.post('/phones/bulk', ah(async (req, res) => {
  const { action, ids } = req.body || {};
  if (!['accept', 'reject', 'delete'].includes(action) || !Array.isArray(ids) || !ids.length || ids.length > 100
    || ids.some(id => typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id))) {
    return res.status(400).json({ error: 'أرسل إجراءً صالحاً ومعرّفات من 1 إلى 100 هاتف' });
  }
  const updated = [], failed = [], newlyApproved = [];
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  for (const id of new Set(ids)) {
    const p = await Phone.findById(id);
    if (!p) { failed.push({ id, error: 'الهاتف غير موجود' }); continue; }
    if (action === 'accept') {
      const missing = missingFor(p);
      if (missing.length) { failed.push({ id, error: `ينقصه: ${missing.join('، ')}` }); continue; }
      if (p.status !== 'approved') newlyApproved.push(p);
      p.status = 'approved';
      p.rejectReason = undefined;
      await p.save();
      audit(req, 'قبول جماعي', p.name);
    } else if (action === 'reject') {
      p.status = 'rejected';
      p.rejectReason = reason;
      await p.save();
      audit(req, 'رفض جماعي', p.name, reason);
    } else {
      await Phone.deleteOne({ _id: p._id });
      await Review.deleteMany({ phone: p._id });
      await Vote.deleteMany({ phone: p._id });
      await Promise.all([PriceWatch.deleteMany({ phone: p._id }), PhonePriceHistory.deleteMany({ phone: p._id })]);
      audit(req, 'حذف جماعي', p.name);
    }
    updated.push(id);
  }
  const historyWarnings = await Promise.all(newlyApproved.map(phone => tryRecordPhonePrice(phone)));
  const historyWarning = historyWarnings.filter(Boolean).join(' ');
  const notificationWarning = newlyApproved.length
    ? await tryNotify(() => notifyNewPhones(newlyApproved))
    : '';
  res.json({ updated, failed, notificationWarning: [historyWarning, notificationWarning].filter(Boolean).join(' ') });
}));

router.get('/export/phones', requireOwner, ah(async (req, res) => {
  if (!['csv', 'json'].includes(req.query.format)) return res.status(400).json({ error: 'صيغة التصدير يجب أن تكون csv أو json' });
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'all';
  const filter = {};
  if (status !== 'all') filter.status = status;
  const search = searchRegex(req.query.q);
  if (search) filter.$or = [{ brand: search }, { name: search }];
  if (req.query.stale === '1' && status === 'approved') {
    const cutoff = new Date(Date.now() - STALE_DAYS * 864e5).toISOString().slice(0, 10);
    filter.$and = [
      { $or: [{ priceAsOf: { $lt: cutoff } }, { priceAsOf: null }] },
      { evidence: { $not: { $elemMatch: { asOf: { $gte: cutoff } } } } }
    ];
  }
  const phones = await Phone.find(filter).sort({ createdAt: -1 }).lean();
  if (req.query.format === 'csv') {
    const fields = ['brand', 'name', 'year', 'price', 'priceAsOf', 'chip', 'ram', 'storage', 'battery', 'charging', 'weight', 'updateYears', 'screen', 'cameras', 'cpuScore', 'cameraScore', 'displayScore', 'status', 'source', 'evidence', 'buyLinks', 'createdAt', 'updatedAt'];
    const csv = [fields, ...phones.map(p => fields.map(field => p[field]))].map(row => row.map(csvCell).join(',')).join('\r\n');
    res.type('text/csv; charset=utf-8').attachment(`phones-${status}-${new Date().toISOString().slice(0, 10)}.csv`).send(`\uFEFF${csv}`);
    return;
  }
  const audit = await AuditLog.find().sort({ createdAt: -1 }).lean();
  res.type('json').attachment(`phone-finder-backup-${new Date().toISOString().slice(0, 10)}.json`)
    .send(JSON.stringify({ exportedAt: new Date().toISOString(), phones, audit }));
}));

router.get('/admins', requireOwner, ah(async (req, res) => {
  const search = searchRegex(req.query.q), filter = search ? { username: search } : {};
  const total = await Admin.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const admins = await Admin.find(filter).select('username role createdAt').sort({ username: 1 })
    .skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  const active = await AdminSession.aggregate([
    { $match: { revokedAt: null, expiresAt: { $gt: new Date() } } },
    { $group: { _id: '$admin', count: { $sum: 1 } } }
  ]);
  const activeByAdmin = new Map(active.map(x => [String(x._id), x.count]));
  res.json({ items: admins.map(a => ({ ...a, role: a.role || 'owner', activeSessions: activeByAdmin.get(String(a._id)) || 0 })), page, pageSize: pager.pageSize, pages, total });
}));

router.post('/admins', requireOwner, validate(adminCreateSchema), ah(async (req, res) => {
  const { username, password, role } = req.body;
  try {
    const admin = await Admin.create({ username, passwordHash: await bcrypt.hash(password, 12), role });
    audit(req, 'إنشاء مشرف', username, role);
    res.status(201).json({ id: String(admin._id), username: admin.username, role: admin.role });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
    throw e;
  }
}));

router.patch('/admins/:id', requireOwner, validate(adminRoleSchema), ah(async (req, res) => {
  const admin = await Admin.findById(req.params.id);
  if (!admin) return res.status(404).json({ error: 'المشرف غير موجود' });
  if (String(admin._id) === req.admin.sub && req.body.role !== 'owner') return res.status(400).json({ error: 'لا يمكنك خفض صلاحية حسابك' });
  if ((admin.role || 'owner') === 'owner' && req.body.role !== 'owner') {
    const owners = await Admin.countDocuments({ $or: [{ role: 'owner' }, { role: { $exists: false } }] });
    if (owners <= 1) return res.status(409).json({ error: 'يجب إبقاء مشرف مالك واحد على الأقل' });
  }
  admin.role = req.body.role;
  await admin.save();
  audit(req, 'تغيير صلاحية مشرف', admin.username, admin.role);
  res.json({ id: String(admin._id), username: admin.username, role: admin.role });
}));

router.delete('/admins/:id', requireOwner, ah(async (req, res) => {
  const admin = await Admin.findById(req.params.id);
  if (!admin) return res.status(404).json({ error: 'المشرف غير موجود' });
  if (String(admin._id) === req.admin.sub) return res.status(400).json({ error: 'لا يمكنك حذف حسابك الحالي' });
  if ((admin.role || 'owner') === 'owner') {
    const owners = await Admin.countDocuments({ $or: [{ role: 'owner' }, { role: { $exists: false } }] });
    if (owners <= 1) return res.status(409).json({ error: 'يجب إبقاء مشرف مالك واحد على الأقل' });
  }
  await AdminSession.updateMany({ admin: admin._id, revokedAt: null }, { revokedAt: new Date() });
  await admin.deleteOne();
  audit(req, 'حذف مشرف', admin.username);
  res.json({ ok: true });
}));

router.get('/sessions', requireOwner, ah(async (req, res) => {
  const filter = { revokedAt: null, expiresAt: { $gt: new Date() } }, search = searchRegex(req.query.q);
  if (search) filter.admin = { $in: await Admin.find({ username: search }).distinct('_id') };
  const total = await AdminSession.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await AdminSession.find(filter).sort({ createdAt: -1 })
    .skip((page - 1) * pager.pageSize).limit(pager.pageSize).populate('admin', 'username role').lean();
  res.json({ items: items.map(s => ({ ...s, current: s.tokenId === req.admin.sid })), page, pageSize: pager.pageSize, pages, total });
}));

router.delete('/sessions/:id', requireOwner, ah(async (req, res) => {
  const session = await AdminSession.findByIdAndUpdate(req.params.id, { revokedAt: new Date() }, { new: true });
  if (!session) return res.status(404).json({ error: 'الجلسة غير موجودة' });
  audit(req, 'إنهاء جلسة مشرف', String(session.admin));
  res.json({ ok: true, current: session.tokenId === req.admin.sid });
}));

router.get('/users', requireOwner, ah(async (req, res) => {
  const search = searchRegex(req.query.q), filter = search ? { username: search } : {};
  const total = await User.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await User.find(filter).select('username supporterExpiresAt createdAt').sort({ username: 1 })
    .skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  res.json({
    items: items.map(user => ({
      ...user,
      supporterActive: Boolean(user.supporterExpiresAt && user.supporterExpiresAt > new Date())
    })),
    page, pageSize: pager.pageSize, pages, total
  });
}));

router.patch('/users/:id/supporter', requireOwner, validate(supporterStatusSchema), ah(async (req, res) => {
  const supporterExpiresAt = req.body.active ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : null;
  const user = await User.findByIdAndUpdate(req.params.id, { supporterExpiresAt }, {
    new: true, runValidators: true
  }).select('username supporterExpiresAt').lean();
  if (!user) return res.status(404).json({ error: 'الحساب غير موجود' });
  audit(req, req.body.active ? 'تفعيل حساب داعم' : 'إلغاء صفة داعم', user.username,
    req.body.active ? 'تحقق الأدمن يدوياً من تبرع لا يقل عن 10 دولارات · صلاحية سنة' : '');
  res.json({ username: user.username, supporterExpiresAt: user.supporterExpiresAt });
}));

router.get('/audit', ah(async (req, res) => {
  const filter = {}, search = searchRegex(req.query.q);
  if (search) filter.$or = [{ admin: search }, { action: search }, { name: search }, { detail: search }];
  const total = await AuditLog.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  res.json({ items, page, pageSize: pager.pageSize, pages, total });
}));

router.get('/analytics', ah(async (req, res) => {
  const parsedDays = Number.parseInt(req.query.days, 10);
  const days = Number.isFinite(parsedDays) ? Math.min(365, Math.max(1, parsedDays)) : 30;
  res.json(await analyticsSummary(days));
}));

// تصفير أصوات هاتف (عند الاشتباه بتلاعب)
router.delete('/phones/:id/votes', ah(async (req, res) => {
  const p = await Phone.findByIdAndUpdate(req.params.id, { upCount: 0, downCount: 0 }, { new: true });
  if (!p) return res.status(404).json({ error: 'غير موجود' });
  await Vote.deleteMany({ phone: p._id });
  audit(req, 'تصفير الأصوات', p.name);
  res.json({ ok: true });
}));

router.get('/reviews', ah(async (req, res) => {
  const search = searchRegex(req.query.q), filter = {};
  if (search) {
    const phoneIds = await Phone.find({ $or: [{ brand: search }, { name: search }] }).distinct('_id');
    filter.$or = [{ name: search }, { text: search }, { phone: { $in: phoneIds } }];
  }
  const total = await Review.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await Review.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pager.pageSize).limit(pager.pageSize).populate('phone', 'name brand').lean();
  res.json({ items, page, pageSize: pager.pageSize, pages, total });
}));

router.get('/reports', ah(async (req, res) => {
  const search = searchRegex(req.query.q), filter = {};
  if (search) filter.$or = [{ phoneName: search }, { label: search }, { value: search }];
  const total = await SpecReport.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await SpecReport.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  const pending = await SpecReport.countDocuments({ status: 'pending' });
  res.json({ items, pending, page, pageSize: pager.pageSize, pages, total });
}));

router.get('/feedback', ah(async (req, res) => {
  const search = searchRegex(req.query.q), filter = {};
  if (search) filter.$or = [{ username: search }, { text: search }];
  const total = await Feedback.countDocuments(filter);
  const pager = pagination(req.query), pages = Math.ceil(total / pager.pageSize);
  const page = Math.min(pager.page, Math.max(1, pages));
  const items = await Feedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pager.pageSize).limit(pager.pageSize).lean();
  const pending = await Feedback.countDocuments({ status: 'new' });
  res.json({ items, pending, page, pageSize: pager.pageSize, pages, total });
}));

router.patch('/feedback/:id/resolve', ah(async (req, res) => {
  const feedback = await Feedback.findByIdAndUpdate(req.params.id, { status: 'resolved' }, { new: true });
  if (!feedback) return res.status(404).json({ error: 'المساهمة غير موجودة' });
  audit(req, 'مراجعة مساهمة زائر', feedback.username, `${feedback.type}: ${feedback.text.slice(0, 100)}`);
  res.json(feedback);
}));

router.delete('/feedback/:id', ah(async (req, res) => {
  const feedback = await Feedback.findByIdAndDelete(req.params.id);
  if (!feedback) return res.status(404).json({ error: 'المساهمة غير موجودة' });
  audit(req, 'حذف مساهمة زائر', feedback.username, `${feedback.type}: ${feedback.text.slice(0, 100)}`);
  res.json({ ok: true });
}));

router.patch('/reports/:id/resolve', ah(async (req, res) => {
  const report = await SpecReport.findByIdAndUpdate(req.params.id, { status: 'resolved' }, { new: true });
  if (!report) return res.status(404).json({ error: 'البلاغ غير موجود' });
  audit(req, 'مراجعة بلاغ مواصفة', report.phoneName, `${report.label}: ${report.value}`);
  res.json(report);
}));

router.delete('/reports/:id', ah(async (req, res) => {
  const report = await SpecReport.findByIdAndDelete(req.params.id);
  if (!report) return res.status(404).json({ error: 'البلاغ غير موجود' });
  audit(req, 'حذف بلاغ مواصفة', report.phoneName, `${report.label}: ${report.value}`);
  res.json({ ok: true });
}));

router.delete('/reviews/:id', ah(async (req, res) => {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (r) audit(req, 'حذف تعليق', '', r.text.slice(0, 60));
  res.json({ ok: true });
}));

module.exports = router;
module.exports.isStale = isStale;
