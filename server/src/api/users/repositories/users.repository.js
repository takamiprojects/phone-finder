const { Favorite, User } = require('../../../models');

function findAccountSummary(userId) {
  return User.findById(userId).select('username supporterExpiresAt').lean();
}

function findUserFavorites(userId) {
  return Favorite.find({ user: userId }).sort({ createdAt: -1 })
    .populate({ path: 'phone', match: { status: 'approved' }, select: 'brand name year price chip' }).lean();
}

function findUserSettings(userId) {
  return User.findById(userId).select('username recoveryEmail notificationPreferences').lean();
}

module.exports = { findAccountSummary, findUserFavorites, findUserSettings };
