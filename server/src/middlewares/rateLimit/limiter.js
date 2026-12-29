const rateLimit = require('express-rate-limit');

module.exports = (windowMs, limit, message) => rateLimit({
  windowMs,
  limit,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: message }
});
