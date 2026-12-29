require('dotenv').config();

const { startServer } = require('./core/server');

async function main() {
  const { close } = await startServer();
  let shuttingDown = false;

  const shutdown = signal => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; closing the API server.`);
    close().catch(error => {
      console.error('Failed to close the API server cleanly:', error);
      process.exitCode = 1;
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) {
  main().catch(error => {
    console.error('Failed to start API server:', error);
    process.exitCode = 1;
  });
}

module.exports = { main };
