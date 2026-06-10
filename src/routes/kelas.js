const express = require('express');
const router  = express.Router();

const { index, show, store, update, destroy, kelasValidation } = require('../controllers/kelasController');
const { authMiddleware } = require('../middleware/auth');

// All routes require authentication
router.use(authMiddleware);

router.get('/',     index);
router.get('/:id',  show);
router.post('/',    kelasValidation, store);
router.put('/:id',  kelasValidation, update);
router.delete('/:id', destroy);

module.exports = router;
