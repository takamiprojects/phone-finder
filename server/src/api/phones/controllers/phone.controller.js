const crypto = require('crypto');
const phoneRepository = require('../repositories/phone.repository');
const { annotatePhones, withVotes } = require('../dto/phone.dto');

async function loadApprovedPhones() {
  const phones = await phoneRepository.findApprovedPhones();
  return annotatePhones(phones.map(withVotes));
}

function deviceOf(req) {
  const token = String(req.headers['x-device'] || '');
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(`dev:${token}`).digest('hex').slice(0, 32);
}

function accountVoter(userId) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(`user:${userId}`).digest('hex').slice(0, 32);
}

function identityOf(req) {
  const userId = req.user && req.user.sub;
  const voter = userId ? accountVoter(userId) : deviceOf(req);
  return voter ? { voter, user: userId || undefined } : null;
}

module.exports = { loadApprovedPhones, deviceOf, accountVoter, identityOf, withVotes };
