const { connectDatabase } = require('../database/connection');
const createApp = require('./app');

async function bootstrap(config) {
  await connectDatabase(config);
  return createApp(config);
}

module.exports = bootstrap;
