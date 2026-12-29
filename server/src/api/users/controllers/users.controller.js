const usersService = require('../services/users.service');

async function favorites(req, res) {
  const result = await usersService.getFavorites(req.user.sub);
  if (!result) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  return res.json(result);
}

async function settings(req, res) {
  const result = await usersService.getSettings(req.user.sub);
  if (!result) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  return res.json(result);
}

module.exports = { favorites, settings };
