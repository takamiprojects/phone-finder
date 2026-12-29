function toNotificationDto(notification) {
  return {
    ...notification,
    _id: String(notification._id),
    phone: notification.phone ? String(notification.phone) : null
  };
}

module.exports = { toNotificationDto };
