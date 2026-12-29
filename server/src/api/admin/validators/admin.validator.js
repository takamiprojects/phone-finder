const z = require('zod');
const { accountSchema } = require('../../auth/validators/auth.validator');
const { phoneSchema, submissionSchema } = require('../../phones/validators/phone.validator');

const adminCreateSchema = accountSchema.extend({ role: z.enum(['owner', 'editor']) });
const adminRoleSchema = z.object({ role: z.enum(['owner', 'editor']) });
const siteSettingsSchema = z.object({ allowSubmissions: z.boolean() }).strict();
const supporterStatusSchema = z.object({ active: z.boolean() }).strict();

module.exports = {
  accountSchema,
  phoneSchema,
  submissionSchema,
  adminCreateSchema,
  adminRoleSchema,
  siteSettingsSchema,
  supporterStatusSchema
};
