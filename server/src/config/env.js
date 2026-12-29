const DEFAULT_PORT = 4000;
const loadDatabaseConfig = require('./database');

function loadConfig(env = process.env) {
  const database = loadDatabaseConfig(env);
  const port = Number(env.PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a number between 0 and 65535.');
  }
  if (!database.mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET is required and must be at least 32 characters long.');
  }

  return {
    port,
    mongoUri: database.mongoUri,
    jwtSecret: env.JWT_SECRET,
    clientOrigin: env.CLIENT_ORIGIN,
    adminOrigin: env.ADMIN_ORIGIN,
    trustProxy: env.TRUST_PROXY
  };
}

module.exports = loadConfig;
