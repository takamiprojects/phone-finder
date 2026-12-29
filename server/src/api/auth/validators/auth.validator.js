const { z } = require('zod');

const accountSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/, 'اسم المستخدم من 3 إلى 24 حرفاً إنجليزياً أو رقماً أو _').transform(value => value.toLowerCase()),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(64, 'كلمة المرور 64 حرفاً كحد أقصى')
    .refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'كلمة المرور طويلة جداً')
});

module.exports = { accountSchema };
