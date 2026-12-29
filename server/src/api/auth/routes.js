const router = require('express').Router();
const { ah } = require('../../shared/utils/helpers/asyncHandler');
const { validate } = require('../../middlewares/validation/validator');
const { loginLimiter } = require('../../middlewares/rateLimit');
const { accountSchema } = require('./validators/auth.validator');
const authController = require('./controllers/auth.controller');

router.post('/register', loginLimiter, validate(accountSchema), ah(authController.register));
router.post('/login', loginLimiter, validate(accountSchema), ah(authController.login));

module.exports = router;
