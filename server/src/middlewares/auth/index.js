module.exports = {
  ...require('./jwt.middleware'),
  ...require('./role.middleware')
};
