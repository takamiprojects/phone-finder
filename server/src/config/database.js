function loadDatabaseConfig(env = process.env) {
  return { mongoUri: env.MONGODB_URI };
}

module.exports = loadDatabaseConfig;
