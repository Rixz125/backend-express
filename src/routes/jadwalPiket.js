const express = require('express');
const router  = express.Router();

const {
  index, show, store, update, destroy,
  jadwalValidation, jadwalUpdateValidation,
} = require('../controllers/jadwalPiketController');
const { authMiddleware } = require('../middleware/auth');

// All routes require authentication
router.use(authMiddleware);

router.get('/',     index);
router.get('/:id',  show);
router.post('/',    jadwalValidation, store);
router.put('/:id',  jadwalUpdateValidation, update);
router.delete('/:id', destroy);

module.exports = router;
