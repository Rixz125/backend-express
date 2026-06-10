const { body, validationResult } = require('express-validator');
const path = require('path');
const fs   = require('fs');
const db   = require('../config/database');

// ─── Validation ────────────────────────────────────────────────────────────────
const absensiValidation = [
  body('siswa_id').isInt({ min: 1 }).withMessage('Siswa wajib dipilih.'),
  body('jadwal_piket_id').isInt({ min: 1 }).withMessage('Jadwal piket wajib dipilih.'),
  body('tanggal').isDate({ format: 'YYYY-MM-DD' }).withMessage('Tanggal tidak valid (YYYY-MM-DD).'),
  body('status')
    .isIn(['Hadir', 'Terlambat', 'Tidak Hadir'])
    .withMessage('Status harus Hadir, Terlambat, atau Tidak Hadir.'),
  body('keterangan').optional().trim(),
];

const absensiUpdateValidation = [
  body('tanggal').optional().isDate({ format: 'YYYY-MM-DD' }).withMessage('Tanggal tidak valid.'),
  body('status')
    .optional()
    .isIn(['Hadir', 'Terlambat', 'Tidak Hadir'])
    .withMessage('Status tidak valid.'),
  body('keterangan').optional().trim(),
];

// ─── Shared query builder ──────────────────────────────────────────────────────
const BASE_SELECT = `
  SELECT
    a.*,
    s.nama       AS nama_siswa,
    s.nis,
    k.nama_kelas,
    t.nama_toilet,
    t.lokasi     AS lokasi_toilet,
    jp.hari,
    jp.jam_mulai,
    jp.jam_selesai,
    u.name       AS dicatat_oleh
  FROM absensi a
  JOIN siswa        s  ON s.id  = a.siswa_id
  JOIN kelas        k  ON k.id  = s.kelas_id
  JOIN jadwal_piket jp ON jp.id = a.jadwal_piket_id
  JOIN toilet       t  ON t.id  = jp.toilet_id
  JOIN users        u  ON u.id  = a.created_by
`;

function buildFotoBuktiUrl(req, fotoBukti) {
  if (!fotoBukti) return null;
  return `${req.protocol}://${req.get('host')}/uploads/absensi/${path.basename(fotoBukti)}`;
}

// ─── GET /api/absensi ──────────────────────────────────────────────────────────
async function index(req, res) {
  const { tanggal, status, kelas_id, siswa_id, dari_tanggal, sampai_tanggal, page = 1, limit = 20 } = req.query;

  try {
    let sql    = BASE_SELECT + ' WHERE 1=1';
    const params = [];

    if (tanggal)         { sql += ' AND a.tanggal = ?';               params.push(tanggal); }
    if (dari_tanggal)    { sql += ' AND a.tanggal >= ?';              params.push(dari_tanggal); }
    if (sampai_tanggal)  { sql += ' AND a.tanggal <= ?';              params.push(sampai_tanggal); }
    if (status)          { sql += ' AND a.status = ?';                params.push(status); }
    if (siswa_id)        { sql += ' AND a.siswa_id = ?';              params.push(siswa_id); }
    if (kelas_id)        { sql += ' AND k.id = ?';                    params.push(kelas_id); }

    sql += ' ORDER BY a.tanggal DESC, a.created_at DESC';

    // Count total
    const countSql = `SELECT COUNT(*) AS total FROM (${sql}) AS sub`;
    const [countRows] = await db.query(countSql, params);
    const total = countRows[0].total;

    // Pagination
    const pageNum   = Math.max(1, parseInt(page));
    const limitNum  = Math.min(100, Math.max(1, parseInt(limit)));
    const offset    = (pageNum - 1) * limitNum;
    sql += ' LIMIT ? OFFSET ?';
    params.push(limitNum, offset);

    const [rows] = await db.query(sql, params);
    const data = rows.map(r => ({ ...r, foto_bukti_url: buildFotoBuktiUrl(req, r.foto_bukti) }));

    return res.json({
      success: true,
      total,
      page: pageNum,
      limit: limitNum,
      last_page: Math.ceil(total / limitNum),
      data,
    });
  } catch (err) {
    console.error('[absensiController.index]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/absensi/:id ──────────────────────────────────────────────────────
async function show(req, res) {
  const { id } = req.params;

  try {
    const [rows] = await db.query(BASE_SELECT + ' WHERE a.id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan.' });
    }
    const data = { ...rows[0], foto_bukti_url: buildFotoBuktiUrl(req, rows[0].foto_bukti) };
    return res.json({ success: true, data });
  } catch (err) {
    console.error('[absensiController.show]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── POST /api/absensi ─────────────────────────────────────────────────────────
async function store(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { siswa_id, jadwal_piket_id, tanggal, status, keterangan } = req.body;
  const foto_bukti = req.file ? req.file.filename : null;
  const created_by = req.user.id;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Validate siswa
    const [siswaRows] = await conn.query('SELECT id FROM siswa WHERE id = ? LIMIT 1', [siswa_id]);
    if (siswaRows.length === 0) {
      await conn.rollback();
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    // Validate jadwal piket
    const [jadwalRows] = await conn.query('SELECT id FROM jadwal_piket WHERE id = ? LIMIT 1', [jadwal_piket_id]);
    if (jadwalRows.length === 0) {
      await conn.rollback();
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Jadwal piket tidak ditemukan.' });
    }

    // Check duplicate for same siswa + jadwal + tanggal
    const [dup] = await conn.query(
      'SELECT id FROM absensi WHERE siswa_id = ? AND jadwal_piket_id = ? AND tanggal = ? LIMIT 1',
      [siswa_id, jadwal_piket_id, tanggal]
    );
    if (dup.length > 0) {
      await conn.rollback();
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(409).json({
        success: false,
        message: 'Absensi untuk siswa, jadwal, dan tanggal ini sudah ada.',
      });
    }

    // Insert absensi
    const [insertResult] = await conn.query(
      `INSERT INTO absensi (siswa_id, jadwal_piket_id, tanggal, status, foto_bukti, keterangan, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [siswa_id, jadwal_piket_id, tanggal, status, foto_bukti, keterangan || null, created_by]
    );

    const absensiId = insertResult.insertId;

    // Insert activity log
    await conn.query(
      `INSERT INTO activity_logs (user_id, action, table_name, record_id, data_before, data_after)
       VALUES (?, 'CREATE', 'absensi', ?, NULL, ?)`,
      [
        created_by,
        absensiId,
        JSON.stringify({ siswa_id, jadwal_piket_id, tanggal, status, keterangan }),
      ]
    );

    await conn.commit();

    // Fetch full record
    const [newRow] = await db.query(BASE_SELECT + ' WHERE a.id = ? LIMIT 1', [absensiId]);
    const data = { ...newRow[0], foto_bukti_url: buildFotoBuktiUrl(req, newRow[0].foto_bukti) };

    return res.status(201).json({ success: true, message: 'Absensi berhasil dicatat.', data });
  } catch (err) {
    await conn.rollback();
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('[absensiController.store]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  } finally {
    conn.release();
  }
}

// ─── PUT /api/absensi/:id ──────────────────────────────────────────────────────
async function update(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { id } = req.params;
  const { tanggal, status, keterangan } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM absensi WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan.' });
    }

    const current = existing[0];
    const newFoto = req.file ? req.file.filename : current.foto_bukti;

    // Remove old photo if replaced
    if (req.file && current.foto_bukti) {
      const oldPath = path.join(__dirname, '../../uploads', 'absensi', path.basename(current.foto_bukti));
      fs.unlink(oldPath, () => {});
    }

    await db.query(
      `UPDATE absensi SET
        tanggal    = COALESCE(?, tanggal),
        status     = COALESCE(?, status),
        foto_bukti = ?,
        keterangan = COALESCE(?, keterangan)
       WHERE id = ?`,
      [tanggal || null, status || null, newFoto, keterangan || null, id]
    );

    // Activity log
    await db.query(
      `INSERT INTO activity_logs (user_id, action, table_name, record_id, data_before, data_after)
       VALUES (?, 'UPDATE', 'absensi', ?, ?, ?)`,
      [
        req.user.id,
        id,
        JSON.stringify({ tanggal: current.tanggal, status: current.status }),
        JSON.stringify({ tanggal, status, keterangan }),
      ]
    );

    const [updated] = await db.query(BASE_SELECT + ' WHERE a.id = ? LIMIT 1', [id]);
    const data = { ...updated[0], foto_bukti_url: buildFotoBuktiUrl(req, updated[0].foto_bukti) };

    return res.json({ success: true, message: 'Absensi berhasil diperbarui.', data });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('[absensiController.update]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── DELETE /api/absensi/:id ───────────────────────────────────────────────────
async function destroy(req, res) {
  const { id } = req.params;

  try {
    const [existing] = await db.query('SELECT * FROM absensi WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Data absensi tidak ditemukan.' });
    }

    // Remove foto if exists
    const absensi = existing[0];
    if (absensi.foto_bukti) {
      const fotoPath = path.join(__dirname, '../../uploads', 'absensi', path.basename(absensi.foto_bukti));
      fs.unlink(fotoPath, () => {});
    }

    // Activity log
    await db.query(
      `INSERT INTO activity_logs (user_id, action, table_name, record_id, data_before, data_after)
       VALUES (?, 'DELETE', 'absensi', ?, ?, NULL)`,
      [req.user.id, id, JSON.stringify(absensi)]
    );

    await db.query('DELETE FROM absensi WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Absensi berhasil dihapus.' });
  } catch (err) {
    console.error('[absensiController.destroy]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/absensi/statistik/summary ───────────────────────────────────────
async function getStatistik(req, res) {
  const { bulan, tahun } = req.query;
  const now  = new Date();
  const m    = bulan  ? String(bulan).padStart(2, '0')  : String(now.getMonth() + 1).padStart(2, '0');
  const y    = tahun  ? tahun : now.getFullYear();

  try {
    const [rows] = await db.query(
      `SELECT status, COUNT(*) AS total
       FROM absensi
       WHERE YEAR(tanggal) = ? AND MONTH(tanggal) = ?
       GROUP BY status`,
      [y, m]
    );

    const result = { hadir: 0, terlambat: 0, tidak_hadir: 0, total: 0 };
    for (const r of rows) {
      if (r.status === 'Hadir')        result.hadir       = r.total;
      if (r.status === 'Terlambat')    result.terlambat   = r.total;
      if (r.status === 'Tidak Hadir')  result.tidak_hadir = r.total;
      result.total += r.total;
    }

    return res.json({ success: true, bulan: m, tahun: y, data: result });
  } catch (err) {
    console.error('[absensiController.getStatistik]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/absensi/siswa/:siswa_id ─────────────────────────────────────────
async function getBySiswa(req, res) {
  const { siswa_id } = req.params;
  const { dari_tanggal, sampai_tanggal } = req.query;

  try {
    // Verify siswa exists
    const [siswaRows] = await db.query('SELECT * FROM siswa WHERE id = ? LIMIT 1', [siswa_id]);
    if (siswaRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    let sql = BASE_SELECT + ' WHERE a.siswa_id = ?';
    const params = [siswa_id];

    if (dari_tanggal)   { sql += ' AND a.tanggal >= ?'; params.push(dari_tanggal); }
    if (sampai_tanggal) { sql += ' AND a.tanggal <= ?'; params.push(sampai_tanggal); }
    sql += ' ORDER BY a.tanggal DESC';

    const [rows] = await db.query(sql, params);
    const data = rows.map(r => ({ ...r, foto_bukti_url: buildFotoBuktiUrl(req, r.foto_bukti) }));

    // Statistik ringkasan
    const statistik = { hadir: 0, terlambat: 0, tidak_hadir: 0, total: data.length };
    for (const r of data) {
      if (r.status === 'Hadir')        statistik.hadir++;
      if (r.status === 'Terlambat')    statistik.terlambat++;
      if (r.status === 'Tidak Hadir')  statistik.tidak_hadir++;
    }

    return res.json({ success: true, siswa: siswaRows[0], statistik, data });
  } catch (err) {
    console.error('[absensiController.getBySiswa]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = {
  index, show, store, update, destroy,
  getStatistik, getBySiswa,
  absensiValidation, absensiUpdateValidation,
};
