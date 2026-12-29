const usersRepository = require('../repositories/users.repository');
const { toFavoritesDto, toUserSettingsDto } = require('../dto');

async function getFavorites(userId) {
  const [user, rows] = await Promise.all([
    usersRepository.findAccountSummary(userId),
    usersRepository.findUserFavorites(userId)
  ]);
  return user ? toFavoritesDto(user, rows) : null;
}

async function getSettings(userId) {
  const user = await usersRepository.findUserSettings(userId);
  return user ? toUserSettingsDto(user) : null;
}

module.exports = { getFavorites, getSettings };
