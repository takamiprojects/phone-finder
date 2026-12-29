const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const adminRepository = require('../repositories/admin.repository');

const DUMMY = bcrypt.hashSync('dummy-password', 10);
const STALE_DAYS = 90;

async function login(username, password) {
  const admin = await adminRepository.findByUsername(username.trim().toLowerCase());
  const valid = await bcrypt.compare(password, admin ? admin.passwordHash : DUMMY);
  if (!admin || !valid) return null;

  const tokenId = crypto.randomBytes(32).toString('hex');
  const role = admin.role || 'owner';
  const token = jwt.sign({ sub: String(admin._id), u: admin.username, role, sid: tokenId }, process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  const claims = jwt.decode(token);
  const session = await adminRepository.createSession(admin._id, tokenId, new Date(claims.exp * 1000));

  return { token, username: admin.username, role, sessionId: String(session._id) };
}

function missingFor(phone) {
  const missing = ['cpuScore', 'cameraScore', 'displayScore', 'priceAsOf'].filter(key => phone[key] == null);
  if (!phone.evidence || !phone.evidence.length) missing.push('evidence');
  return missing;
}

function isStale(phone) {
  const lastVerified = [phone.priceAsOf, ...(phone.evidence || []).map(item => item.asOf)]
    .filter(Boolean).sort().pop();
  return !lastVerified || (Date.now() - new Date(lastVerified).getTime()) / 864e5 > STALE_DAYS;
}

function recordAudit(admin, action, name = '', detail = '') {
  return adminRepository.createAuditLog({ admin, action, name, detail }).catch(error => {
    console.error('تعذّر تسجيل عملية المشرف:', error);
  });
}

module.exports = { login, missingFor, isStale, recordAudit, STALE_DAYS };
