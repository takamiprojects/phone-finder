const jwt = require('jsonwebtoken');
const { Admin, AdminSession } = require('./models');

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

exports.requireOwner = (req, res, next) => req.admin.role === 'owner'
  ? next()
  : res.status(403).json({ error: 'هذه العملية للمشرف المالك فقط' });

exports.requireUser = (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (user.role !== 'user' || typeof user.u !== 'string') return res.status(401).json({ error: 'سجّل الدخول أولاً' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'سجّل الدخول أولاً' });
  }
};
