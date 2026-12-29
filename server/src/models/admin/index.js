const mongoose = require('mongoose');
const { Schema } = mongoose;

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

const auditSchema = new Schema({
  admin: { type: String, required: true },
  action: { type: String, required: true },
  name: { type: String, default: '' },
  detail: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

const siteSettingsSchema = new Schema({
  key: { type: String, required: true, unique: true, default: 'global' },
  allowSubmissions: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = {
  Admin: mongoose.model('Admin', adminSchema),
  AdminSession: mongoose.model('AdminSession', adminSessionSchema),
  AuditLog: mongoose.model('AuditLog', auditSchema),
  SiteSettings: mongoose.model('SiteSettings', siteSettingsSchema)
};
