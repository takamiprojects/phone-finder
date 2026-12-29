const bcrypt = require('bcryptjs');
const router = require('express').Router();
const { Favorite, Feedback, Phone, PhonePriceHistory, PriceWatch, User, UserNotification } = require('../../models');
const { accountSettingsSchema, priceWatchSchema, userFeedbackSchema } = require('./validators/users.validator');
const { ah } = require('../../shared/utils/helpers/asyncHandler');
const { checkId } = require('../../shared/utils/validators/objectId');
const { validate } = require('../../middlewares/validation/validator');
const { accountSettingsLimiter, feedbackLimiter } = require('../../middlewares/rateLimit');
const { requireUser } = require('../../middlewares/auth');
const { recordPhonePrice } = require('../phones/services/price-history.service');
const { tokenFor } = require('../auth/services/auth.service');
const usersController = require('./controllers/users.controller');

router.param('id', checkId);

router.use(requireUser);

router.post('/feedback', feedbackLimiter, validate(userFeedbackSchema), ah(async (req, res) => {
  const user = await User.findById(req.user.sub).select('username').lean();
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  const feedback = await Feedback.create({
    user: user._id,
    username: user.username,
    type: req.body.type,
    text: req.body.text
  });
  res.status(201).json({ id: String(feedback._id), message: 'شكراً لك، وصلت مساهمتك وستظهر للأدمن لمراجعتها.' });
}));

router.get('/favorites', ah(usersController.favorites));

router.get('/settings', ah(usersController.settings));

router.patch('/settings', accountSettingsLimiter, validate(accountSettingsSchema), ah(async (req, res) => {
  const user = await User.findById(req.user.sub);
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  if (!await bcrypt.compare(req.body.currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }

  const changed = [];
  if (req.body.username !== undefined && req.body.username !== user.username) {
    user.username = req.body.username;
    changed.push('اسم المستخدم');
  }
  if (req.body.recoveryEmail !== undefined && req.body.recoveryEmail !== (user.recoveryEmail || '')) {
    user.recoveryEmail = req.body.recoveryEmail;
    changed.push('بريد الاستعادة');
  }
  if (req.body.newPassword) {
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    changed.push('كلمة المرور');
  }

  let notificationWarning = '';
  if (changed.length) {
    try {
      await user.save();
    } catch (e) {
      if (e.code === 11000) return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
      throw e;
    }
    try {
      await UserNotification.create({
        user: user._id,
        type: 'security',
        message: `تم تحديث إعدادات أمان حسابك: ${changed.join('، ')}.`
      });
    } catch (e) {
      console.error('تعذّر حفظ إشعار تغيير إعدادات الحساب:', e);
      notificationWarning = 'تم حفظ إعدادات الحساب، لكن تعذّر حفظ إشعار الأمان.';
    }
  }

  res.json({
    token: tokenFor(user),
    username: user.username,
    recoveryEmail: user.recoveryEmail || '',
    changed,
    warning: notificationWarning
  });
}));

router.get('/price-watches', ah(async (req, res) => {
  const user = await User.findById(req.user.sub).select('supporterExpiresAt').lean();
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  if (!user.supporterExpiresAt || user.supporterExpiresAt <= new Date()) {
    return res.status(403).json({ error: 'مرصد الأسعار متاح لحسابات الداعمين فقط' });
  }

  const rows = await PriceWatch.find({ user: req.user.sub })
    .sort({ createdAt: -1 })
    .populate({ path: 'phone', match: { status: 'approved' }, select: 'brand name price priceAsOf' })
    .lean();
  const watches = await Promise.all(rows.filter(row => row.phone).map(async row => {
    await recordPhonePrice(row.phone, row.createdAt);
    const history = await PhonePriceHistory.find({ phone: row.phone._id })
      .sort({ recordedAt: -1 }).limit(30).lean();
    return {
      id: String(row.phone._id),
      brand: row.phone.brand,
      name: row.phone.name,
      price: row.phone.price,
      targetPrice: row.targetPrice,
      history: history.reverse().map(point => ({ price: point.price, recordedAt: point.recordedAt }))
    };
  }));
  res.json({ watches, limit: 5 });
}));

router.put('/price-watches/:id', validate(priceWatchSchema), ah(async (req, res) => {
  const user = await User.findById(req.user.sub).select('supporterExpiresAt').lean();
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  if (!user.supporterExpiresAt || user.supporterExpiresAt <= new Date()) {
    return res.status(403).json({ error: 'مرصد الأسعار متاح لحسابات الداعمين فقط' });
  }
  const phone = await Phone.findOne({ _id: req.params.id, status: 'approved' }).select('brand name price').lean();
  if (!phone) return res.status(404).json({ error: 'الهاتف غير موجود' });

  let watch = await PriceWatch.findOne({ user: req.user.sub, phone: phone._id });
  const isNew = !watch;
  if (isNew && await PriceWatch.countDocuments({ user: req.user.sub }) >= 5) {
    return res.status(409).json({ error: 'وصلت إلى حد متابعة 5 هواتف' });
  }

  const targetChanged = isNew || watch.targetPrice !== req.body.targetPrice;
  if (isNew) {
    try {
      watch = await PriceWatch.create({
        user: req.user.sub,
        phone: phone._id,
        targetPrice: req.body.targetPrice
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      watch = await PriceWatch.findOneAndUpdate(
        { user: req.user.sub, phone: phone._id },
        { $set: { targetPrice: req.body.targetPrice } },
        { new: true, runValidators: true }
      );
    }
  } else {
    watch.targetPrice = req.body.targetPrice;
    await watch.save();
  }

  await recordPhonePrice(phone, watch.createdAt);
  let notificationWarning = '';
  const reached = targetChanged && phone.price <= req.body.targetPrice;
  if (reached) {
    try {
      await UserNotification.create({
        user: req.user.sub,
        type: 'price_target',
        phone: phone._id,
        message: `السعر الحالي لهاتف ${phone.brand} ${phone.name} هو $${phone.price}، وقد بلغ سعرك المستهدف $${req.body.targetPrice}.`
      });
    } catch (error) {
      console.error('تعذّر إنشاء إشعار السعر المستهدف:', error);
      notificationWarning = 'تم حفظ المتابعة، لكن تعذّر إنشاء إشعار السعر المستهدف.';
    }
  }
  res.json({
    watch: { id: String(phone._id), targetPrice: watch.targetPrice, price: phone.price },
    reached,
    warning: notificationWarning
  });
}));

router.delete('/price-watches/:id', ah(async (req, res) => {
  const user = await User.findById(req.user.sub).select('supporterExpiresAt').lean();
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  if (!user.supporterExpiresAt || user.supporterExpiresAt <= new Date()) {
    return res.status(403).json({ error: 'مرصد الأسعار متاح لحسابات الداعمين فقط' });
  }
  const result = await PriceWatch.deleteOne({ user: req.user.sub, phone: req.params.id });
  if (!result.deletedCount) return res.status(404).json({ error: 'الهاتف غير موجود في مرصد الأسعار' });
  res.json({ watching: false });
}));

router.put('/favorites/:id', ah(async (req, res) => {
  const phone = await Phone.exists({ _id: req.params.id, status: 'approved' });
  if (!phone) return res.status(404).json({ error: 'الهاتف غير موجود' });
  try {
    await Favorite.updateOne(
      { user: req.user.sub, phone: req.params.id },
      { $setOnInsert: { user: req.user.sub, phone: req.params.id } },
      { upsert: true }
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  res.json({ favorite: true });
}));

router.delete('/favorites/:id', ah(async (req, res) => {
  await Favorite.deleteOne({ user: req.user.sub, phone: req.params.id });
  res.json({ favorite: false });
}));

module.exports = router;
