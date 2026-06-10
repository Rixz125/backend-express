const express = require('express');
const router  = express.Router();

const {
  index, show, store, update, destroy,
  siswaValidation, siswaUpdateValidation,
} = require('../controllers/siswaController');
const { authMiddleware } = require('../middleware/auth');
const { uploadSiswa }    = require('../middleware/upload');

// All routes require authentication
router.use(authMiddleware);

router.get('/',     index);
router.get('/:id',  show);

// POST: accepts optional foto upload
router.post('/',
  uploadSiswa.single('foto'),
  siswaValidation,
  store
);

// PUT: accepts optional foto upload
router.put('/:id',
  uploadSiswa.single('foto'),
  siswaUpdateValidation,
  update
);

router.delete('/:id', destroy);

module.exports = router;
