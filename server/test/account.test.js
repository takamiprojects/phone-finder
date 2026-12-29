const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { accountSchema } = require('../src/api/auth/validators/auth.validator');
const { accountSettingsSchema, priceWatchSchema, userFeedbackSchema } = require('../src/api/users/validators/users.validator');
const { notificationPreferencesSchema } = require('../src/api/notifications/validators/notifications.validator');
const { requireAdmin, requireOwner, requireUser } = require('../src/middlewares/auth');

test('الحساب: اسم مستخدم موحّد وكلمة مرور آمنة بلا بريد إلكتروني', () => {
  const valid = accountSchema.safeParse({ username: '  My_Phone7 ', password: 'a secure password' });
  assert.strictEqual(valid.success, true);
  assert.deepStrictEqual(valid.data, { username: 'my_phone7', password: 'a secure password' });
  assert.strictEqual(accountSchema.safeParse({ username: 'ab', password: '12345678' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'اسم مستخدم', password: '12345678' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'valid_name', password: '1234567' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'valid_name', password: 'é'.repeat(40) }).success, false);
});

test('إعدادات الحساب: بريد استعادة صالح وتغيير واحد على الأقل وكلمة مرور قوية', () => {
  const valid = accountSettingsSchema.safeParse({
    currentPassword: 'existing password',
    username: '  My_Phone7 ',
    recoveryEmail: '  USER@example.com '
  });
  assert.strictEqual(valid.success, true);
  assert.deepStrictEqual(valid.data, {
    currentPassword: 'existing password',
    username: 'my_phone7',
    recoveryEmail: 'user@example.com'
  });
  assert.strictEqual(accountSettingsSchema.safeParse({ currentPassword: 'current' }).success, false);
  assert.strictEqual(accountSettingsSchema.safeParse({ currentPassword: 'current', recoveryEmail: 'not-an-email' }).success, false);
  assert.strictEqual(accountSettingsSchema.safeParse({ currentPassword: 'current', newPassword: 'short' }).success, false);
});

test('تفضيلات الإشعارات تقبل الأنواع المدعومة فقط', () => {
  assert.strictEqual(notificationPreferencesSchema.safeParse({ newPhones: true, priceDrops: false }).success, true);
  assert.strictEqual(notificationPreferencesSchema.safeParse({ newPhones: true }).success, false);
  assert.strictEqual(notificationPreferencesSchema.safeParse({ newPhones: true, priceDrops: false, security: false }).success, false);
});

test('سعر التنبيه المستهدف ضمن نطاق الأسعار ولا يقبل حقولاً إضافية', () => {
  assert.strictEqual(priceWatchSchema.safeParse({ targetPrice: 50 }).success, true);
  assert.strictEqual(priceWatchSchema.safeParse({ targetPrice: 5000 }).success, true);
  assert.strictEqual(priceWatchSchema.safeParse({ targetPrice: 49 }).success, false);
  assert.strictEqual(priceWatchSchema.safeParse({ targetPrice: 5001 }).success, false);
  assert.strictEqual(priceWatchSchema.safeParse({ targetPrice: 200, phone: 'other' }).success, false);
});

test('مساهمات الزوار: تقبل الأفكار وبلاغات المشاكل بنص محدود دون حقول إضافية', () => {
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'idea', text: 'أضيفوا مقارنة بين الهواتف' }).success, true);
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'problem', text: 'زر البحث لا يعمل عند الضغط عليه' }).success, true);
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'unknown', text: 'رسالة صحيحة الطول' }).success, false);
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'idea', text: 'قصير' }).success, false);
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'idea', text: 'x'.repeat(1001) }).success, false);
  assert.strictEqual(userFeedbackSchema.safeParse({ type: 'idea', text: 'اقتراح إضافة', extra: true }).success, false);
});

test('رمز المستخدم لا يمنح صلاحيات الأدمن، والمالك وحده يدير الحسابات', () => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-thirty-two-characters';
  const invoke = (middleware, role, sid) => {
    let status, body, next = false;
    const token = jwt.sign({ sub: '000000000000000000000001', u: 'sample', role, sid }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    const req = { headers: { authorization: `Bearer ${token}` }, admin: { role } };
    const res = {
      status(code) { status = code; return this; },
      json(value) { body = value; return this; }
    };
    middleware(req, res, () => { next = true; });
    return { status, body, next };
  };
  try {
    assert.strictEqual(invoke(requireAdmin, 'user').status, 401);
    assert.strictEqual(invoke(requireUser, 'admin').status, 401);
    assert.strictEqual(invoke(requireOwner, 'editor').status, 403);
    assert.strictEqual(invoke(requireOwner, 'owner').next, true);
    assert.strictEqual(invoke(requireUser, 'user').next, true);
  } finally {
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  }
});
