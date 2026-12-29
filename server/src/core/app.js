const express = require('express');
const helmet = require('helmet');
const { apiLimiter } = require('../middlewares/rateLimit');
const { requireAdmin } = require('../middlewares/auth');
const apiRoutes = require('../api');
const corsMiddleware = require('../middlewares/cors.middleware');
const { notFound, errorHandler } = require('../middlewares/error.middleware');

function createApp(config) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', Number(config.trustProxy));
  app.use(helmet());
  app.use(corsMiddleware(config));
  app.use('/api/admin/phones/import', requireAdmin, express.json({ limit: '600kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use('/api', apiLimiter);
  app.use('/api', apiRoutes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
