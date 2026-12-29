const { Admin, AdminSession, AuditLog } = require('../../../models');

function findByUsername(username) {
  return Admin.findOne({ username });
}

function createSession(admin, tokenId, expiresAt) {
  return AdminSession.create({ admin, tokenId, expiresAt });
}

function createAuditLog(entry) {
  return AuditLog.create(entry);
}

module.exports = { findByUsername, createSession, createAuditLog };
