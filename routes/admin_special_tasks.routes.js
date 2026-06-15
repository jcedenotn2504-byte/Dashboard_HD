const router = require('express').Router();
const adminSpecialTasksController = require('../controllers/admin_special_tasks.controller');
const sessionAuth = require('../middleware/sessionAuth');

router.use(sessionAuth);
router.get('/', adminSpecialTasksController.listAdminSpecialTasks);
router.post('/detect', adminSpecialTasksController.detectAdminSpecialTask);
router.post('/execute', adminSpecialTasksController.executeAdminSpecialTask);
router.post('/execute-natural', adminSpecialTasksController.executeAdminSpecialTaskFromText);
router.post('/execute-profile', adminSpecialTasksController.executeProfileTask);

module.exports = router;
