const authService = require('../services/auth.service');
const { toAuthDto } = require('../dto');

async function register(req, res) {
  try {
    const user = await authService.register(req.body.username, req.body.password);
    return res.status(201).json(toAuthDto(user));
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
    throw error;
  }
}

async function login(req, res) {
  const user = await authService.authenticate(req.body.username, req.body.password);
  if (!user) return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
  return res.json(toAuthDto(user));
}

module.exports = { register, login };
