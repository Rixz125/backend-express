const express   = require('express');
const router    = express.Router();

const authRoutes      = require('./auth');
const kelasRoutes     = require('./kelas');
const siswaRoutes     = require('./siswa');
const toiletRoutes    = require('./toilet');
const jadwalRoutes    = require('./jadwalPiket');
const absensiRoutes   = require('./absensi');
const exportRoutes    = require('./export');
const dashboardRoutes = require('./dashboard');

// ─── Mount all sub-routers under /api ─────────────────────────────────────────
router.use('/auth',         authRoutes);
router.use('/kelas',        kelasRoutes);
router.use('/siswa',        siswaRoutes);
router.use('/toilet',       toiletRoutes);
router.use('/jadwal-piket', jadwalRoutes);
router.use('/absensi',      absensiRoutes);
router.use('/export',       exportRoutes);
router.use('/dashboard',    dashboardRoutes);

module.exports = router;
