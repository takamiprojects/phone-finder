function toFavoritesDto(user, rows) {
  const active = Boolean(user.supporterExpiresAt && user.supporterExpiresAt > new Date());
  return {
    username: user.username,
    favorites: rows.filter(row => row.phone).map(({ phone }) => ({
      id: String(phone._id),
      brand: phone.brand,
      name: phone.name,
      year: phone.year,
      price: phone.price,
      chip: phone.chip
    })),
    supporter: { active, expiresAt: active ? user.supporterExpiresAt : null }
  };
}

function toUserSettingsDto(user) {
  const preferences = user.notificationPreferences || {};
  return {
    username: user.username,
    recoveryEmail: user.recoveryEmail || '',
    notificationPreferences: {
      newPhones: Boolean(preferences.newPhones),
      priceDrops: Boolean(preferences.priceDrops)
    }
  };
}

module.exports = { toFavoritesDto, toUserSettingsDto };
