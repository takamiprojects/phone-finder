const http = require('http');
const { loadConfig } = require('../config');
const { disconnectDatabase } = require('../database/connection');
const bootstrap = require('./bootstrap');

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = error => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

async function startServer() {
  const config = loadConfig();
  const app = await bootstrap(config);
  const server = http.createServer(app);

  try {
    await listen(server, config.port);
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }

  console.log(`API على http://localhost:${server.address().port}`);

  let closePromise;
  function close() {
    if (!closePromise) {
      closePromise = new Promise((resolve, reject) => {
        server.close(async error => {
          if (error) return reject(error);
          try {
            await disconnectDatabase();
            resolve();
          } catch (disconnectError) {
            reject(disconnectError);
          }
        });
      });
    }
    return closePromise;
  }

  return { app, server, config, close };
}

module.exports = { startServer };
