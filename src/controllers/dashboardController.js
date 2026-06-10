const db = require('../config/database');

/**
 * GET /api/dashboard
 * Returns aggregated statistics for the dashboard.
 */
async function getDashboard(req, res) {
  try {
    const now   = new Date();
    const year  = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');

    // ── Totals ────────────────────────────────────────────────────────────────
    const [[{ total_siswa }]]   = await db.query('SELECT COUNT(*) AS total_siswa   FROM siswa');
    const [[{ total_kelas }]]   = await db.query('SELECT COUNT(*) AS total_kelas   FROM kelas');
    const [[{ total_toilet }]]  = await db.query('SELECT COUNT(*) AS total_toilet  FROM toilet');
    const [[{ total_jadwal }]]  = await db.query('SELECT COUNT(*) AS total_jadwal  FROM jadwal_piket');

    // ── Statistik kehadiran bulan ini ─────────────────────────────────────────
    const [statRows] = await db.query(
      `SELECT status, COUNT(*) AS total
       FROM absensi
       WHERE YEAR(tanggal) = ? AND MONTH(tanggal) = ?
       GROUP BY status`,
      [year, month]
    );

    const statistik_kehadiran = { hadir: 0, terlambat: 0, tidak_hadir: 0 };
    for (const r of statRows) {
      if (r.status === 'Hadir')        statistik_kehadiran.hadir       = r.total;
      if (r.status === 'Terlambat')    statistik_kehadiran.terlambat   = r.total;
      if (r.status === 'Tidak Hadir')  statistik_kehadiran.tidak_hadir = r.total;
    }

    // ── Kehadiran per hari (last 7 days) ──────────────────────────────────────
    const [perHariRows] = await db.query(
      `SELECT
         a.tanggal,
         SUM(CASE WHEN a.status = 'Hadir'        THEN 1 ELSE 0 END) AS hadir,
         SUM(CASE WHEN a.status = 'Terlambat'    THEN 1 ELSE 0 END) AS terlambat,
         SUM(CASE WHEN a.status = 'Tidak Hadir'  THEN 1 ELSE 0 END) AS tidak_hadir,
         COUNT(*) AS total
       FROM absensi a
       WHERE a.tanggal >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY a.tanggal
       ORDER BY a.tanggal ASC`,
      []
    );

    // Fill missing days with zeros
    const kehadiran_per_hari = [];
    for (let i = 6; i >= 0; i--) {
      const d     = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const found   = perHariRows.find(r => {
        const rd = r.tanggal instanceof Date ? r.tanggal.toISOString().split('T')[0] : String(r.tanggal).split('T')[0];
        return rd === dateStr;
      });
      kehadiran_per_hari.push({
        tanggal:     dateStr,
        hadir:       found ? Number(found.hadir)       : 0,
        terlambat:   found ? Number(found.terlambat)   : 0,
        tidak_hadir: found ? Number(found.tidak_hadir) : 0,
        total:       found ? Number(found.total)        : 0,
      });
    }

    // ── Absensi terbaru (last 5) ───────────────────────────────────────────────
    const [absensiTerbaru] = await db.query(
      `SELECT
         a.id,
         a.tanggal,
         a.status,
         a.keterangan,
         s.nama    AS nama_siswa,
         s.nis,
         k.nama_kelas,
         t.nama_toilet,
         jp.hari
       FROM absensi a
       JOIN siswa        s  ON s.id  = a.siswa_id
       JOIN kelas        k  ON k.id  = s.kelas_id
       JOIN jadwal_piket jp ON jp.id = a.jadwal_piket_id
       JOIN toilet       t  ON t.id  = jp.toilet_id
       ORDER BY a.created_at DESC
       LIMIT 5`,
      []
    );

    return res.json({
      success: true,
      data: {
        total_siswa:         Number(total_siswa),
        total_kelas:         Number(total_kelas),
        total_toilet:        Number(total_toilet),
        total_jadwal:        Number(total_jadwal),
        statistik_kehadiran,
        kehadiran_per_hari,
        absensi_terbaru:     absensiTerbaru,
        periode:             { bulan: month, tahun: year },
      },
    });
  } catch (err) {
    console.error('[dashboardController.getDashboard]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { getDashboard };
