const { tokenFor } = require('../services/auth.service');

function toAuthDto(user) {
  return { token: tokenFor(user), username: user.username };
}

module.exports = { toAuthDto };
