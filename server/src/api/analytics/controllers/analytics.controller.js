const analyticsService = require('../services/analytics.service');
const { analyticsEventSchema } = require('../validators/analytics.validator');

async function recordEvent(req, res) {
  if (req.get('X-Analytics-Consent') !== '1') return res.status(204).end();
  const parsed = analyticsEventSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'بيانات الإحصاءات غير صالحة' });
  return res.json(await analyticsService.recordEvent(parsed.data));
}

module.exports = { recordEvent };
