const mongoose = require('mongoose');
const { Schema } = mongoose;

const analyticsDailySchema = new Schema({
  day: { type: String, required: true },
  metric: { type: String, enum: ['search', 'view', 'recommendation', 'priority', 'comparison', 'budget', 'filter'], required: true },
  key: { type: String, required: true, maxlength: 120 },
  count: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { versionKey: false });
analyticsDailySchema.index({ day: 1, metric: 1, key: 1 }, { unique: true });

module.exports = { AnalyticsDaily: mongoose.model('AnalyticsDaily', analyticsDailySchema) };
