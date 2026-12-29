const cors = require('cors');

module.exports = config => cors({
  origin: [config.clientOrigin, config.adminOrigin].filter(Boolean),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Device', 'X-Analytics-Consent']
});
