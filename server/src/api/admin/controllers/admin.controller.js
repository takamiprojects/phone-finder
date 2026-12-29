const adminService = require('../services/admin.service');

async function login(req, res) {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'أدخل اسم المستخدم وكلمة السر' });
  }
  const session = await adminService.login(username, password);
  if (!session) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  return res.json(session);
}

module.exports = { login };
