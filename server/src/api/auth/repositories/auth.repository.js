const { User } = require('../../../models');

function findUserByUsername(username) {
  return User.findOne({ username });
}

function createUser(user) {
  return User.create(user);
}

module.exports = { findUserByUsername, createUser };
