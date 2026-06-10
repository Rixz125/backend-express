const { body, validationResult } = require('express-validator');
const db = require('../config/database');

// ─── Validation ────────────────────────────────────────────────────────────────
const jadwalValidation = [
  body('siswa_id').isInt({ min: 1 }).withMessage('Siswa wajib dipilih.'),
  body('toilet_id').isInt({ min: 1 }).withMessage('Toilet wajib dipilih.'),
  body('hari')
    .isIn(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'])
    .withMessage('Hari tidak valid.'),
  body('jam_mulai')
    .matches(/^\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Format jam mulai tidak valid (HH:MM).'),
  body('jam_selesai')
    .matches(/^\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Format jam selesai tidak valid (HH:MM).'),
];

const jadwalUpdateValidation = [
  body('siswa_id').optional().isInt({ min: 1 }).withMessage('Siswa tidak valid.'),
  body('toilet_id').optional().isInt({ min: 1 }).withMessage('Toilet tidak valid.'),
  body('hari')
    .optional()
    .isIn(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'])
    .withMessage('Hari tidak valid.'),
  body('jam_mulai')
    .optional()
    .matches(/^\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Format jam mulai tidak valid.'),
  body('jam_selesai')
    .optional()
    .matches(/^\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Format jam selesai tidak valid.'),
];

// ─── GET /api/jadwal-piket ─────────────────────────────────────────────────────
async function index(req, res) {
  const { siswa_id, toilet_id, hari } = req.query;

  try {
    let sql = `
      SELECT jp.*,
             s.nama  AS nama_siswa,
             s.nis,
             k.nama_kelas,
             t.nama_toilet,
             t.lokasi,
             t.lantai
      FROM jadwal_piket jp
      JOIN siswa  s ON s.id = jp.siswa_id
      JOIN kelas  k ON k.id = s.kelas_id
      JOIN toilet t ON t.id = jp.toilet_id
      WHERE 1=1
    `;
    const params = [];

    if (siswa_id) { sql += ' AND jp.siswa_id = ?';  params.push(siswa_id); }
    if (toilet_id) { sql += ' AND jp.toilet_id = ?'; params.push(toilet_id); }
    if (hari) { sql += ' AND jp.hari = ?'; params.push(hari); }

    sql += ` ORDER BY FIELD(jp.hari,'Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'), jp.jam_mulai ASC`;

    const [rows] = await db.query(sql, params);
    return res.json({ success: true, total: rows.length, data: rows });
  } catch (err) {
    console.error('[jadwalPiketController.index]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/jadwal-piket/:id ─────────────────────────────────────────────────
async function show(req, res) {
  const { id } = req.params;

  try {
    const [rows] = await db.query(`
      SELECT jp.*,
             s.nama AS nama_siswa, s.nis,
             k.nama_kelas,
             t.nama_toilet, t.lokasi, t.lantai
      FROM jadwal_piket jp
      JOIN siswa  s ON s.id = jp.siswa_id
      JOIN kelas  k ON k.id = s.kelas_id
      JOIN toilet t ON t.id = jp.toilet_id
      WHERE jp.id = ? LIMIT 1
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Jadwal piket tidak ditemukan.' });
    }
    return res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('[jadwalPiketController.show]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── POST /api/jadwal-piket ────────────────────────────────────────────────────
async function store(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { siswa_id, toilet_id, hari, jam_mulai, jam_selesai } = req.body;

  try {
    // Validate siswa
    const [siswaRows] = await db.query('SELECT id FROM siswa WHERE id = ? LIMIT 1', [siswa_id]);
    if (siswaRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    // Validate toilet
    const [toiletRows] = await db.query('SELECT id FROM toilet WHERE id = ? LIMIT 1', [toilet_id]);
    if (toiletRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Toilet tidak ditemukan.' });
    }

    // Check duplicate: same siswa + hari
    const [dup] = await db.query(
      'SELECT id FROM jadwal_piket WHERE siswa_id = ? AND hari = ? LIMIT 1',
      [siswa_id, hari]
    );
    if (dup.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Siswa sudah memiliki jadwal piket pada hari tersebut.',
      });
    }

    const [result] = await db.query(
      'INSERT INTO jadwal_piket (siswa_id, toilet_id, hari, jam_mulai, jam_selesai) VALUES (?, ?, ?, ?, ?)',
      [siswa_id, toilet_id, hari, jam_mulai, jam_selesai]
    );

    const [newRow] = await db.query(`
      SELECT jp.*, s.nama AS nama_siswa, s.nis, k.nama_kelas, t.nama_toilet, t.lokasi, t.lantai
      FROM jadwal_piket jp
      JOIN siswa s ON s.id = jp.siswa_id JOIN kelas k ON k.id = s.kelas_id
      JOIN toilet t ON t.id = jp.toilet_id
      WHERE jp.id = ?
    `, [result.insertId]);

    return res.status(201).json({ success: true, message: 'Jadwal piket berhasil ditambahkan.', data: newRow[0] });
  } catch (err) {
    console.error('[jadwalPiketController.store]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── PUT /api/jadwal-piket/:id ─────────────────────────────────────────────────
async function update(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { id } = req.params;
  const { siswa_id, toilet_id, hari, jam_mulai, jam_selesai } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM jadwal_piket WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Jadwal piket tidak ditemukan.' });
    }

    const cur = existing[0];
    const newSiswaId  = siswa_id  || cur.siswa_id;
    const newHari     = hari      || cur.hari;

    // Check duplicate (exclude current)
    if (siswa_id || hari) {
      const [dup] = await db.query(
        'SELECT id FROM jadwal_piket WHERE siswa_id = ? AND hari = ? AND id != ? LIMIT 1',
        [newSiswaId, newHari, id]
      );
      if (dup.length > 0) {
        return res.status(409).json({
          success: false,
          message: 'Siswa sudah memiliki jadwal piket pada hari tersebut.',
        });
      }
    }

    await db.query(
      `UPDATE jadwal_piket SET
        siswa_id    = COALESCE(?, siswa_id),
        toilet_id   = COALESCE(?, toilet_id),
        hari        = COALESCE(?, hari),
        jam_mulai   = COALESCE(?, jam_mulai),
        jam_selesai = COALESCE(?, jam_selesai)
       WHERE id = ?`,
      [siswa_id || null, toilet_id || null, hari || null, jam_mulai || null, jam_selesai || null, id]
    );

    const [updated] = await db.query(`
      SELECT jp.*, s.nama AS nama_siswa, s.nis, k.nama_kelas, t.nama_toilet, t.lokasi, t.lantai
      FROM jadwal_piket jp
      JOIN siswa s ON s.id = jp.siswa_id JOIN kelas k ON k.id = s.kelas_id
      JOIN toilet t ON t.id = jp.toilet_id
      WHERE jp.id = ?
    `, [id]);

    return res.json({ success: true, message: 'Jadwal piket berhasil diperbarui.', data: updated[0] });
  } catch (err) {
    console.error('[jadwalPiketController.update]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── DELETE /api/jadwal-piket/:id ──────────────────────────────────────────────
async function destroy(req, res) {
  const { id } = req.params;

  try {
    const [existing] = await db.query('SELECT * FROM jadwal_piket WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Jadwal piket tidak ditemukan.' });
    }

    // Check absensi using this jadwal
    const [absensiRows] = await db.query('SELECT COUNT(*) AS cnt FROM absensi WHERE jadwal_piket_id = ?', [id]);
    if (absensiRows[0].cnt > 0) {
      return res.status(409).json({
        success: false,
        message: `Jadwal piket tidak dapat dihapus karena memiliki ${absensiRows[0].cnt} data absensi.`,
      });
    }

    await db.query('DELETE FROM jadwal_piket WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Jadwal piket berhasil dihapus.' });
  } catch (err) {
    console.error('[jadwalPiketController.destroy]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { index, show, store, update, destroy, jadwalValidation, jadwalUpdateValidation };
