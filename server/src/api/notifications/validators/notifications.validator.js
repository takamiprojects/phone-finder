const { z } = require('zod');

const notificationPreferencesSchema = z.object({
  newPhones: z.boolean(),
  priceDrops: z.boolean()
}).strict();

module.exports = { notificationPreferencesSchema };
