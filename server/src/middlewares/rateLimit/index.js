const createLimiter = require('./limiter');

module.exports = {
  apiLimiter: createLimiter(60 * 1000, 600, 'طلبات كثيرة، حاول بعد قليل'),
  submitLimiter: createLimiter(60 * 60 * 1000, 10, 'تجاوزت الحد المسموح لإرسال الهواتف، حاول لاحقاً'),
  voteLimiter: createLimiter(60 * 60 * 1000, 200, 'تصويت كثير من هذه الشبكة، حاول لاحقاً'),
  reviewLimiter: createLimiter(60 * 60 * 1000, 20, 'تجاوزت الحد المسموح للتعليقات، حاول لاحقاً'),
  reportLimiter: createLimiter(60 * 60 * 1000, 30, 'تجاوزت الحد المسموح للإبلاغ، حاول لاحقاً'),
  feedbackLimiter: createLimiter(60 * 60 * 1000, 5, 'تجاوزت الحد المسموح للإرسال، حاول لاحقاً'),
  loginLimiter: createLimiter(15 * 60 * 1000, 10, 'محاولات دخول كثيرة، حاول بعد قليل'),
  accountSettingsLimiter: createLimiter(15 * 60 * 1000, 10, 'محاولات تغيير إعدادات كثيرة، حاول بعد قليل')
};
