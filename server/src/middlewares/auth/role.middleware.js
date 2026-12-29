exports.requireOwner = (req, res, next) => req.admin.role === 'owner'
  ? next()
  : res.status(403).json({ error: 'هذه العملية للمشرف المالك فقط' });
