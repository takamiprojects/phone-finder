const jwt = require('jsonwebtoken');

exports.requireAdmin = (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'غير مصرّح' });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!req.admin.sub || !req.admin.u || (req.admin.role && req.admin.role !== 'admin')) return res.status(401).json({ error: 'غير مصرّح' });
    next();
  } catch {
    res.status(401).json({ error: 'غير مصرّح' });
  }
};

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
