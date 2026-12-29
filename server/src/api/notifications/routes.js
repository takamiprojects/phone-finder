const router = require('express').Router();
const { ah } = require('../../shared/utils/helpers/asyncHandler');
const { checkId } = require('../../shared/utils/validators/objectId');
const { validate } = require('../../middlewares/validation/validator');
const { requireUser } = require('../../middlewares/auth');
const { notificationPreferencesSchema } = require('./validators/notifications.validator');
const notificationsController = require('./controllers/notifications.controller');

router.param('id', checkId);
router.use(requireUser);
router.patch('/preferences', validate(notificationPreferencesSchema), ah(notificationsController.updatePreferences));
router.get('/unread-count', ah(notificationsController.unreadCount));
router.get('/', ah(notificationsController.list));
router.patch('/:id/read', ah(notificationsController.markRead));

module.exports = router;
