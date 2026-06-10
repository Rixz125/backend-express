const express = require('express');
const router  = express.Router();

const { exportExcel, exportPDF } = require('../controllers/exportController');
const { authMiddleware }         = require('../middleware/auth');

// All routes require authentication
router.use(authMiddleware);

// GET /api/export/excel?dari_tanggal=&sampai_tanggal=&status=&kelas_id=
router.get('/excel', exportExcel);

// GET /api/export/pdf?dari_tanggal=&sampai_tanggal=&status=&kelas_id=
router.get('/pdf',   exportPDF);

module.exports = router;
