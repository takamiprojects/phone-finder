const { z } = require('zod');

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
}).strict().superRefine((event, context) => {
  if (event.type === 'search' && !event.phoneIds.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'أرسل هاتفاً واحداً على الأقل' });
  if (event.type === 'comparison' && (event.phoneIds.length < 2 || event.phoneIds.length > 3)) context.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'قارن هاتفين أو ثلاثة' });
  if (event.type === 'recommendation' && !event.priorities.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'أرسل الأولويات المختارة' });
  if (event.type !== 'recommendation' && event.priorities.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'الأولويات مطلوبة للتوصيات فقط' });
  if (new Set(event.phoneIds).size !== event.phoneIds.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ['phoneIds'], message: 'المعرّفات المكررة غير مسموحة' });
  if (new Set(event.priorities.map(priority => priority.key)).size !== event.priorities.length) context.addIssue({ code: z.ZodIssueCode.custom, path: ['priorities'], message: 'الأولويات المكررة غير مسموحة' });
});

module.exports = { analyticsEventSchema };
