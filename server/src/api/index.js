const express = require('express');

const router = express.Router();

router.get('/health', (req, res) => res.json({ ok: true }));
router.use('/admin', require('./admin'));
router.use('/account', require('./auth'));
router.use('/account/notifications', require('./notifications'));
router.use('/account', require('./users'));
router.use('/analytics', require('./analytics'));
router.use('/', require('./phones'));

module.exports = router;
