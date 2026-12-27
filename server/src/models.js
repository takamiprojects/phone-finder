const mongoose = require('mongoose');
const { Schema } = mongoose;
const { REASONS } = require('./constants');

const phoneSchema = new Schema({
  brand: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  year: { type: Number, required: true },
  price: { type: Number, required: true },
  chip: { type: String, required: true },
  ram: { type: Number, required: true },
  storage: { type: Number, required: true },
  battery: { type: Number, required: true },
  charging: { type: Number, required: true },
  screen: { type: String, required: true },
  cameras: { type: String, required: true },
  priceAsOf: { type: String, default: null },
  weight: { type: Number, default: null },
  updateYears: { type: Number, default: null },
  // درجات 0-100 يكملها الأدمن قبل القبول. تُعدّ "موثّقة" فقط إذا وُجد لها دليل في evidence
  cpuScore: { type: Number, default: null },
  cameraScore: { type: Number, default: null },
  displayScore: { type: Number, default: null },
  buyLinks: [{ _id: false, store: String, url: String, affiliate: { type: Boolean, default: false } }],
  evidence: [{ _id: false, field: { type: String, enum: ['price', 'cpu', 'camera', 'display', 'specs'] }, label: String, url: String, asOf: String }],
  upCount: { type: Number, default: 0 },     // عدد التأييدات (يُحدَّث بـ $inc عند كل تصويت)
  downCount: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  rejectReason: { type: String },
  source: { type: String, enum: ['seed', 'submission', 'admin'], default: 'submission' },
  key: { type: String, unique: true }
}, { timestamps: true });

// منع تكرار نفس الهاتف (الشركة + الاسم + السنة)
phoneSchema.pre('validate', function (next) {
  this.key = `${this.brand}|${this.name}|${this.year}`.toLowerCase();
  next();
});

const reviewSchema = new Schema({
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true, index: true },
  name: { type: String, trim: true, maxlength: 30, default: '' },
  text: { type: String, trim: true, minlength: 10, maxlength: 400, required: true },
  voter: { type: String, required: true } // بصمة مشفّرة (HMAC) لمعرّف الجهاز، لا نخزّن المعرّف نفسه
}, { timestamps: true });
reviewSchema.index({ phone: 1, voter: 1 }, { unique: true }); // تعليق واحد لكل جهاز لكل هاتف

const specReportSchema = new Schema({
  phone: { type: Schema.Types.ObjectId, required: true, index: true },
  phoneName: { type: String, required: true },
  field: { type: String, enum: ['chip', 'ram', 'storage', 'battery', 'charging', 'screen', 'cameras', 'weight', 'updateYears'], required: true },
  label: { type: String, required: true },
  value: { type: String, required: true },
  status: { type: String, enum: ['pending', 'resolved'], default: 'pending', index: true }
}, { timestamps: true });

const voteSchema = new Schema({
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true, index: true },
  voter: { type: String, required: true },
  vote: { type: Number, enum: [1, -1], required: true },   // 1 تأييد، -1 عدم تأييد
  reason: { type: String, enum: REASONS }
}, { timestamps: true });
voteSchema.index({ phone: 1, voter: 1 }, { unique: true }); // صوت واحد لكل جهاز لكل هاتف

const adminSchema = new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner', 'editor'], default: 'owner' }
}, { timestamps: true });

const adminSessionSchema = new Schema({
  admin: { type: Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
  tokenId: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  revokedAt: { type: Date, default: null }
}, { timestamps: { createdAt: true, updatedAt: false } });

const analyticsDailySchema = new Schema({
  day: { type: String, required: true },
  metric: { type: String, enum: ['search', 'view', 'recommendation', 'priority', 'comparison', 'budget', 'filter'], required: true },
  key: { type: String, required: true, maxlength: 120 },
  count: { type: Number, default: 0, min: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { versionKey: false });
analyticsDailySchema.index({ day: 1, metric: 1, key: 1 }, { unique: true });

const userSchema = new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true });

const favoriteSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true }
}, { timestamps: true });
favoriteSchema.index({ user: 1, phone: 1 }, { unique: true });

const auditSchema = new Schema({
  admin: { type: String, required: true },
  action: { type: String, required: true },
  name: { type: String, default: '' },
  detail: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

module.exports = {
  AuditLog: mongoose.model('AuditLog', auditSchema),
  AdminSession: mongoose.model('AdminSession', adminSessionSchema),
  AnalyticsDaily: mongoose.model('AnalyticsDaily', analyticsDailySchema),
  Phone: mongoose.model('Phone', phoneSchema),
  Review: mongoose.model('Review', reviewSchema),
  SpecReport: mongoose.model('SpecReport', specReportSchema),
  Vote: mongoose.model('Vote', voteSchema),
  Favorite: mongoose.model('Favorite', favoriteSchema),
  User: mongoose.model('User', userSchema),
  Admin: mongoose.model('Admin', adminSchema)
};
