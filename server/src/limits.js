const rateLimit = require('express-rate-limit');
const mk = (windowMs, limit, msg) =>
  rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { error: msg } });

module.exports = {
  apiLimiter: mk(60 * 1000, 600, 'طلبات كثيرة، حاول بعد قليل'),
  submitLimiter: mk(60 * 60 * 1000, 10, 'تجاوزت الحد المسموح لإرسال الهواتف، حاول لاحقاً'),
  voteLimiter: mk(60 * 60 * 1000, 200, 'تصويت كثير من هذه الشبكة، حاول لاحقاً'),   // سخيّ لأن شبكات الجوال تشارك عنواناً واحداً
  reviewLimiter: mk(60 * 60 * 1000, 20, 'تجاوزت الحد المسموح للتعليقات، حاول لاحقاً'),
  reportLimiter: mk(60 * 60 * 1000, 30, 'تجاوزت الحد المسموح للإبلاغ، حاول لاحقاً'),
  feedbackLimiter: mk(60 * 60 * 1000, 5, 'تجاوزت الحد المسموح للإرسال، حاول لاحقاً'),
  loginLimiter: mk(15 * 60 * 1000, 10, 'محاولات دخول كثيرة، حاول بعد قليل'),
  accountSettingsLimiter: mk(15 * 60 * 1000, 10, 'محاولات تغيير إعدادات كثيرة، حاول بعد قليل')
};
