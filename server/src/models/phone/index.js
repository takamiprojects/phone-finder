const mongoose = require('mongoose');
const { Schema } = mongoose;
const { REASONS } = require('../../shared/constants');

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
  cpuScore: { type: Number, default: null },
  cameraScore: { type: Number, default: null },
  displayScore: { type: Number, default: null },
  buyLinks: [{ _id: false, store: String, url: String, affiliate: { type: Boolean, default: false } }],
  evidence: [{ _id: false, field: { type: String, enum: ['price', 'cpu', 'camera', 'display', 'specs'] }, label: String, url: String, asOf: String }],
  upCount: { type: Number, default: 0 },
  downCount: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  rejectReason: { type: String },
  source: { type: String, enum: ['seed', 'submission', 'admin'], default: 'submission' },
  key: { type: String, unique: true }
}, { timestamps: true });

phoneSchema.pre('validate', function (next) {
  this.key = `${this.brand}|${this.name}|${this.year}`.toLowerCase();
  next();
});

const reviewSchema = new Schema({
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  name: { type: String, trim: true, maxlength: 30, default: '' },
  text: { type: String, trim: true, minlength: 10, maxlength: 400, required: true },
  voter: { type: String, required: true }
}, { timestamps: true });
reviewSchema.index({ phone: 1, voter: 1 }, { unique: true });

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
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  voter: { type: String, required: true },
  vote: { type: Number, enum: [1, -1], required: true },
  reason: { type: String, enum: REASONS }
}, { timestamps: true });
voteSchema.index({ phone: 1, voter: 1 }, { unique: true });

const phonePriceHistorySchema = new Schema({
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true },
  price: { type: Number, required: true, min: 50, max: 5000 },
  recordedAt: { type: Date, required: true, default: Date.now }
}, { versionKey: false });
phonePriceHistorySchema.index({ phone: 1, recordedAt: -1 });

module.exports = {
  Phone: mongoose.model('Phone', phoneSchema),
  Review: mongoose.model('Review', reviewSchema),
  SpecReport: mongoose.model('SpecReport', specReportSchema),
  Vote: mongoose.model('Vote', voteSchema),
  PhonePriceHistory: mongoose.model('PhonePriceHistory', phonePriceHistorySchema)
};
