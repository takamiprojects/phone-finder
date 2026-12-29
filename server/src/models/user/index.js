const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  recoveryEmail: { type: String, trim: true, lowercase: true, default: '' },
  supporterExpiresAt: { type: Date, default: null },
  notificationPreferences: {
    newPhones: { type: Boolean, default: false },
    priceDrops: { type: Boolean, default: false }
  }
}, { timestamps: true });

const userNotificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['security', 'new_phone', 'price_drop', 'price_target'], required: true },
  message: { type: String, required: true, maxlength: 300 },
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', default: null },
  readAt: { type: Date, default: null }
}, { timestamps: { createdAt: true, updatedAt: false } });
userNotificationSchema.index({ user: 1, createdAt: -1 });
userNotificationSchema.index({ user: 1, readAt: 1 });

const priceWatchSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true },
  targetPrice: { type: Number, required: true, min: 50, max: 5000 }
}, { timestamps: true });
priceWatchSchema.index({ user: 1, phone: 1 }, { unique: true });
priceWatchSchema.index({ phone: 1, targetPrice: 1 });

const feedbackSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true, trim: true },
  type: { type: String, enum: ['idea', 'problem'], required: true },
  text: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['new', 'resolved'], default: 'new', index: true }
}, { timestamps: { createdAt: true, updatedAt: false } });
feedbackSchema.index({ status: 1, createdAt: -1 });

const favoriteSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  phone: { type: Schema.Types.ObjectId, ref: 'Phone', required: true }
}, { timestamps: true });
favoriteSchema.index({ user: 1, phone: 1 }, { unique: true });

module.exports = {
  User: mongoose.model('User', userSchema),
  UserNotification: mongoose.model('UserNotification', userNotificationSchema),
  PriceWatch: mongoose.model('PriceWatch', priceWatchSchema),
  Feedback: mongoose.model('Feedback', feedbackSchema),
  Favorite: mongoose.model('Favorite', favoriteSchema)
};
