const jwt = require('jsonwebtoken');
const { Admin, AdminSession } = require('../../models');

function userFromAuthorization(header) {
  const token = String(header || '').startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (user.role !== 'user' || typeof user.u !== 'string' || typeof user.sub !== 'string') return null;
    return user;
  } catch {
    return null;
  }
}

exports.requireAdmin = async (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'غير مصرّح' });
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'غير مصرّح' });
  }
  if (!claims.sub || !claims.u || !claims.sid) return res.status(401).json({ error: 'غير مصرّح' });
  try {
    const [session, admin] = await Promise.all([
      AdminSession.findOne({ tokenId: claims.sid, admin: claims.sub, revokedAt: null, expiresAt: { $gt: new Date() } }).lean(),
      Admin.findById(claims.sub).select('username role').lean()
    ]);
    if (!session || !admin || admin.username !== claims.u) return res.status(401).json({ error: 'غير مصرّح' });
    req.admin = { sub: String(admin._id), u: admin.username, role: admin.role || 'owner', sid: claims.sid };
    next();
  } catch (e) {
    next(e);
  }
};

exports.optionalUser = (req, res, next) => {
  const authorization = req.headers.authorization;
  if (!authorization) return next();
  const user = userFromAuthorization(authorization);
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  req.user = user;
  next();
};

exports.requireUser = (req, res, next) => {
  const user = userFromAuthorization(req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  req.user = user;
  next();
};
