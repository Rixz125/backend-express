const express = require('express');
const router  = express.Router();

const {
  index, show, store, update, destroy,
  getStatistik, getBySiswa,
  absensiValidation, absensiUpdateValidation,
} = require('../controllers/absensiController');
const { authMiddleware } = require('../middleware/auth');
const { uploadAbsensi }  = require('../middleware/upload');

// All routes require authentication
router.use(authMiddleware);

// ⚠️ Specific routes MUST come before parameterized routes to avoid conflicts
router.get('/statistik/summary', getStatistik);
router.get('/siswa/:siswa_id',   getBySiswa);

router.get('/',     index);
router.get('/:id',  show);

// POST: accepts optional foto_bukti upload
router.post('/',
  uploadAbsensi.single('foto_bukti'),
  absensiValidation,
  store
);

// PUT: accepts optional foto_bukti upload
router.put('/:id',
  uploadAbsensi.single('foto_bukti'),
  absensiUpdateValidation,
  update
);

router.delete('/:id', destroy);

module.exports = router;
