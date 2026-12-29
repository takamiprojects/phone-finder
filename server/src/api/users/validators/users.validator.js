const { z } = require('zod');
const { txt } = require('../../../shared/validators/common');
const { accountSchema } = require('../../auth/validators/auth.validator');

const accountSettingsSchema = z.object({
  currentPassword: z.string().min(1).max(64),
  username: accountSchema.shape.username.optional(),
  recoveryEmail: z.union([
    z.string().trim().email('أدخل بريداً إلكترونياً صالحاً').max(254).transform(value => value.toLowerCase()),
    z.literal('')
  ]).optional(),
  newPassword: accountSchema.shape.password.optional()
}).strict().refine(data =>
  data.username !== undefined || data.recoveryEmail !== undefined || data.newPassword !== undefined,
{ message: 'أدخل إعداداً واحداً على الأقل لتغييره' });

const priceWatchSchema = z.object({
  targetPrice: z.number().min(50).max(5000)
}).strict();

const userFeedbackSchema = z.object({
  type: z.enum(['idea', 'problem']),
  text: txt(10, 1000)
}).strict();

module.exports = { accountSettingsSchema, priceWatchSchema, userFeedbackSchema };
