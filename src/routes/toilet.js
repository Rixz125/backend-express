const express = require('express');
const router  = express.Router();

const { index, show, store, update, destroy, toiletValidation } = require('../controllers/toiletController');
const { authMiddleware } = require('../middleware/auth');

// All routes require authentication
router.use(authMiddleware);

router.get('/',     index);
router.get('/:id',  show);
router.post('/',    toiletValidation, store);
router.put('/:id',  toiletValidation, update);
router.delete('/:id', destroy);

module.exports = router;
