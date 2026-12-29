const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const authRepository = require('../repositories/auth.repository');

const DUMMY = bcrypt.hashSync('dummy-password', 10);

function tokenFor(user) {
  return jwt.sign({ u: user.username, role: 'user' }, process.env.JWT_SECRET, {
    subject: String(user._id),
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h'
  });
}

async function register(username, password) {
  const passwordHash = await bcrypt.hash(password, 12);
  return authRepository.createUser({ username, passwordHash });
}

async function authenticate(username, password) {
  const user = await authRepository.findUserByUsername(username);
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY);
  return user && valid ? user : null;
}

module.exports = { register, authenticate, tokenFor };
