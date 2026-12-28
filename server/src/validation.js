const { z } = require('zod');
const { REASONS } = require('./constants');

const STORAGES = [16, 32, 64, 128, 256, 512, 1024, 2048];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const txt = (min, max) => z.string().trim().min(min).max(max).refine(s => !/[<>]/.test(s), 'الرمزان < و > غير مسموحين');
const score = max => z.number().min(0).max(max).nullable().optional();

const evidenceItem = z.object({
  field: z.enum(['price', 'cpu', 'camera', 'display', 'specs']),
  label: txt(2, 80),
  url: z.string().trim().max(300).refine(u => u === '' || /^https?:\/\/[^\s<>"']+$/.test(u), 'رابط غير صالح').nullable().optional(),
  asOf: z.string().regex(DATE, 'التاريخ بصيغة YYYY-MM-DD')
});

const buyLink = z.object({
  store: txt(2, 40),
  url: z.string().trim().max(300).refine(u => /^https?:\/\/[^\s<>"']+$/.test(u), 'رابط غير صالح'),
  affiliate: z.boolean().optional()
});

const phoneSchema = z.object({
  brand: txt(2, 30),
  name: txt(2, 60),
  year: z.number().int().min(2015).max(new Date().getFullYear() + 1),
  price: z.number().min(50).max(5000),
  priceAsOf: z.string().regex(DATE, 'التاريخ بصيغة YYYY-MM-DD').nullable().optional(),
  chip: txt(2, 60),
  ram: z.number().int().min(1).max(32),
  storage: z.number().int().refine(v => STORAGES.includes(v), 'قيمة تخزين غير معتادة'),
  battery: z.number().int().min(1000).max(10000),
  charging: z.number().min(0).max(300),
  weight: z.number().min(80).max(600).nullable().optional(),
  updateYears: z.number().min(0).max(10).nullable().optional(),
  screen: txt(3, 80),
  cameras: txt(3, 120),
  cpuScore: score(100),      // درجة 0-100 (مثلاً Geekbench 6 متعدد النوى ÷ 12000 × 100)
  cameraScore: score(100),   // درجة 0-100 (مثلاً (DXOMARK − 100) ÷ 80 × 100)
  displayScore: score(100),
  buyLinks: z.array(buyLink).max(5).optional(),
  evidence: z.array(evidenceItem).max(12).optional()
});

const submissionSchema = phoneSchema;

const reviewSchema = z.object({
  name: z.string().trim().max(30).optional(),
  text: txt(10, 400)
});

const specReportSchema = z.object({
  field: z.enum(['chip', 'ram', 'storage', 'battery', 'charging', 'screen', 'cameras', 'weight', 'updateYears'])
}).strict();

// تأييد (1) / عدم تأييد (-1) / سحب الصوت (0)، والسبب اختياري ولعدم التأييد فقط
const voteSchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  reason: z.enum(REASONS).optional()
}).refine(d => d.reason === undefined || d.vote === -1, { message: 'السبب لعدم التأييد فقط', path: ['reason'] });

const accountSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/, 'اسم المستخدم من 3 إلى 24 حرفاً إنجليزياً أو رقماً أو _').transform(s => s.toLowerCase()),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(64, 'كلمة المرور 64 حرفاً كحد أقصى')
    .refine(s => Buffer.byteLength(s, 'utf8') <= 72, 'كلمة المرور طويلة جداً')
});

const accountSettingsSchema = z.object({
  currentPassword: z.string().min(1).max(64),
  username: accountSchema.shape.username.optional(),
  recoveryEmail: z.union([
    z.string().trim().email('أدخل بريداً إلكترونياً صالحاً').max(254).transform(s => s.toLowerCase()),
    z.literal('')
  ]).optional(),
  newPassword: accountSchema.shape.password.optional()
}).strict().refine(data =>
  data.username !== undefined || data.recoveryEmail !== undefined || data.newPassword !== undefined,
{ message: 'أدخل إعداداً واحداً على الأقل لتغييره' });

const notificationPreferencesSchema = z.object({
  newPhones: z.boolean(),
  priceDrops: z.boolean()
}).strict();

const priceWatchSchema = z.object({
  targetPrice: z.number().min(50).max(5000)
}).strict();

const userFeedbackSchema = z.object({
  type: z.enum(['idea', 'problem']),
  text: txt(10, 1000)
}).strict();

const analyticsEventSchema = z.object({
  type: z.enum(['search', 'recommendation', 'comparison']),
  phoneIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(12).default([]),
  priorities: z.array(z.object({
    key: z.enum(['cpu', 'camera', 'display', 'battery', 'approval', 'value', 'storage', 'ram', 'charge', 'updates', 'weight']),
    weight: z.number().int().min(1).max(5)
  })).max(8).default([]),
  budgetBand: z.enum(['under_150', '150_300', '300_600', '600_1000', 'over_1000']).optional(),
  os: z.enum(['all', 'ios', 'android']).optional(),
  brands: z.array(z.string().trim().min(2).max(30)).max(20).default([]),
  verifiedOnly: z.boolean().optional()
}).strict().superRefine((event, ctx) => {
  if (event.type === 'search' && !event.phoneIds.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'أرسل هاتفاً واحداً على الأقل' });
  if (event.type === 'comparison' && (event.phoneIds.length < 2 || event.phoneIds.length > 3)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'قارن هاتفين أو ثلاثة' });
  if (event.type === 'recommendation' && !event.priorities.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'أرسل الأولويات المختارة' });
  if (event.type !== 'recommendation' && event.priorities.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'الأولويات مطلوبة للتوصيات فقط' });
  if (new Set(event.phoneIds).size !== event.phoneIds.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'المعرّفات المكررة غير مسموحة' });
  if (new Set(event.priorities.map(p => p.key)).size !== event.priorities.length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'الأولويات المكررة غير مسموحة' });
});

module.exports = { phoneSchema, submissionSchema, reviewSchema, specReportSchema, voteSchema, accountSchema, accountSettingsSchema, notificationPreferencesSchema, priceWatchSchema, userFeedbackSchema, analyticsEventSchema };
