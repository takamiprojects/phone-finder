const router = require('express').Router();
const { ah } = require('../../shared/utils/helpers/asyncHandler');
const analyticsController = require('./controllers/analytics.controller');

router.post('/events', ah(analyticsController.recordEvent));

module.exports = router;
