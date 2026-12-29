const { User, UserNotification } = require('../../../models');

function updatePreferences(userId, preferences) {
  return User.findByIdAndUpdate(
    userId,
    { $set: { notificationPreferences: preferences } },
    { new: true, runValidators: true }
  ).select('notificationPreferences').lean();
}

function countUnread(userId) {
  return UserNotification.countDocuments({ user: userId, readAt: null });
}

function findRecent(userId) {
  return UserNotification.find({ user: userId })
    .sort({ createdAt: -1 }).limit(30).select('type message phone readAt createdAt').lean();
}

function markRead(userId, notificationId) {
  return UserNotification.findOneAndUpdate(
    { _id: notificationId, user: userId, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true }
  ).select('type message readAt createdAt').lean();
}

module.exports = { updatePreferences, countUnread, findRecent, markRead };
