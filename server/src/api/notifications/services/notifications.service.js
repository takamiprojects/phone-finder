const { Favorite, PriceWatch, User, UserNotification } = require('../../../models');
const notificationsRepository = require('../repositories/notifications.repository');
const { toNotificationDto } = require('../dto');

async function updatePreferences(userId, preferences) {
  const user = await notificationsRepository.updatePreferences(userId, preferences);
  if (!user) return null;
  const saved = user.notificationPreferences || {};
  return {
    notificationPreferences: {
      newPhones: Boolean(saved.newPhones),
      priceDrops: Boolean(saved.priceDrops)
    }
  };
}

async function unreadCount(userId) {
  return { unreadCount: await notificationsRepository.countUnread(userId) };
}

async function list(userId) {
  const [notifications, unreadCount] = await Promise.all([
    notificationsRepository.findRecent(userId),
    notificationsRepository.countUnread(userId)
  ]);
  return { notifications: notifications.map(toNotificationDto), unreadCount };
}

async function markRead(userId, notificationId) {
  return notificationsRepository.markRead(userId, notificationId);
}

async function notifyNewPhones(phones) {
  if (!phones.length) return 0;
  const users = await User.find({ 'notificationPreferences.newPhones': true }).select('_id').lean();
  if (!users.length) return 0;

  const notifications = phones.flatMap(phone => users.map(user => ({
    user: user._id,
    type: 'new_phone',
    phone: phone._id,
    message: `هاتف جديد متاح: ${phone.brand} ${phone.name}.`
  })));
  await UserNotification.insertMany(notifications, { ordered: false });
  return notifications.length;
}

async function notifyPriceDrop(phone, oldPrice) {
  if (phone.status !== 'approved' || phone.price >= oldPrice) return 0;
  const favoriteUsers = await Favorite.distinct('user', { phone: phone._id });
  if (!favoriteUsers.length) return 0;
  const users = await User.find({
    _id: { $in: favoriteUsers },
    'notificationPreferences.priceDrops': true
  }).select('_id').lean();
  if (!users.length) return 0;

  await UserNotification.insertMany(users.map(user => ({
    user: user._id,
    type: 'price_drop',
    phone: phone._id,
    message: `انخفض سعر ${phone.brand} ${phone.name} من $${oldPrice} إلى $${phone.price}.`
  })), { ordered: false });
  return users.length;
}

async function notifyPriceTarget(phone, oldPrice) {
  if (phone.status !== 'approved' || phone.price >= oldPrice) return 0;
  const watches = await PriceWatch.find({
    phone: phone._id,
    targetPrice: { $gte: phone.price, $lt: oldPrice }
  }).select('user targetPrice').lean();
  if (!watches.length) return 0;

  await UserNotification.insertMany(watches.map(watch => ({
    user: watch.user,
    type: 'price_target',
    phone: phone._id,
    message: `بلغ ${phone.brand} ${phone.name} سعرك المستهدف: انخفض إلى $${phone.price} (هدفك $${watch.targetPrice}).`
  })), { ordered: false });
  return watches.length;
}

async function tryNotify(operation) {
  try {
    await operation();
    return '';
  } catch (error) {
    console.error('تعذّر إنشاء إشعارات الموقع:', error);
    return 'تم تنفيذ العملية، لكن تعذّر إنشاء بعض الإشعارات.';
  }
}

module.exports = {
  notifyNewPhones,
  notifyPriceDrop,
  notifyPriceTarget,
  tryNotify,
  updatePreferences,
  unreadCount,
  list,
  markRead
};
