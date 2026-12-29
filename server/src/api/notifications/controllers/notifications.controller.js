const notificationsService = require('../services/notifications.service');

async function updatePreferences(req, res) {
  const result = await notificationsService.updatePreferences(req.user.sub, req.body);
  if (!result) return res.status(401).json({ error: 'سجّل الدخول أولاً' });
  return res.json(result);
}

async function unreadCount(req, res) {
  return res.json(await notificationsService.unreadCount(req.user.sub));
}

async function list(req, res) {
  return res.json(await notificationsService.list(req.user.sub));
}

async function markRead(req, res) {
  const notification = await notificationsService.markRead(req.user.sub, req.params.id);
  if (!notification) return res.status(404).json({ error: 'الإشعار غير موجود أو تمت مراجعته' });
  return res.json({ notification });
}

module.exports = { updatePreferences, unreadCount, list, markRead };
