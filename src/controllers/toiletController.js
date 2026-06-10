const { body, validationResult } = require('express-validator');
const db = require('../config/database');

// ─── Validation ────────────────────────────────────────────────────────────────
const toiletValidation = [
  body('nama_toilet').trim().notEmpty().withMessage('Nama toilet wajib diisi.').isLength({ max: 100 }),
  body('lokasi').optional().trim().isLength({ max: 150 }),
  body('lantai').optional().trim().isLength({ max: 20 }),
  body('keterangan').optional().trim(),
];

// ─── GET /api/toilet ───────────────────────────────────────────────────────────
async function index(req, res) {
  try {
    const [rows] = await db.query('SELECT * FROM toilet ORDER BY nama_toilet ASC');
    return res.json({ success: true, total: rows.length, data: rows });
  } catch (err) {
    console.error('[toiletController.index]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/toilet/:id ───────────────────────────────────────────────────────
async function show(req, res) {
  const { id } = req.params;
  try {
    const [rows] = await db.query('SELECT * FROM toilet WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Toilet tidak ditemukan.' });
    }

    // Include jadwal that use this toilet
    const [jadwal] = await db.query(`
      SELECT jp.*, s.nama AS nama_siswa, s.nis
      FROM jadwal_piket jp
      JOIN siswa s ON s.id = jp.siswa_id
      WHERE jp.toilet_id = ?
      ORDER BY FIELD(jp.hari,'Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'), jp.jam_mulai ASC
    `, [id]);

    return res.json({ success: true, data: { ...rows[0], jadwal_piket: jadwal } });
  } catch (err) {
    console.error('[toiletController.show]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── POST /api/toilet ──────────────────────────────────────────────────────────
async function store(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { nama_toilet, lokasi, lantai, keterangan } = req.body;

  try {
    const [result] = await db.query(
      'INSERT INTO toilet (nama_toilet, lokasi, lantai, keterangan) VALUES (?, ?, ?, ?)',
      [nama_toilet, lokasi || null, lantai || null, keterangan || null]
    );
    const [newRow] = await db.query('SELECT * FROM toilet WHERE id = ?', [result.insertId]);
    return res.status(201).json({ success: true, message: 'Toilet berhasil ditambahkan.', data: newRow[0] });
  } catch (err) {
    console.error('[toiletController.store]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── PUT /api/toilet/:id ───────────────────────────────────────────────────────
async function update(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { id } = req.params;
  const { nama_toilet, lokasi, lantai, keterangan } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM toilet WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Toilet tidak ditemukan.' });
    }

    await db.query(
      `UPDATE toilet SET
        nama_toilet = COALESCE(?, nama_toilet),
        lokasi      = COALESCE(?, lokasi),
        lantai      = COALESCE(?, lantai),
        keterangan  = COALESCE(?, keterangan)
       WHERE id = ?`,
      [nama_toilet || null, lokasi || null, lantai || null, keterangan || null, id]
    );

    const [updated] = await db.query('SELECT * FROM toilet WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Toilet berhasil diperbarui.', data: updated[0] });
  } catch (err) {
    console.error('[toiletController.update]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── DELETE /api/toilet/:id ────────────────────────────────────────────────────
async function destroy(req, res) {
  const { id } = req.params;

  try {
    const [existing] = await db.query('SELECT * FROM toilet WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Toilet tidak ditemukan.' });
    }

    // Check jadwal
    const [jadwalRows] = await db.query('SELECT COUNT(*) AS cnt FROM jadwal_piket WHERE toilet_id = ?', [id]);
    if (jadwalRows[0].cnt > 0) {
      return res.status(409).json({
        success: false,
        message: `Toilet tidak dapat dihapus karena masih digunakan dalam ${jadwalRows[0].cnt} jadwal piket.`,
      });
    }

    await db.query('DELETE FROM toilet WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Toilet berhasil dihapus.' });
  } catch (err) {
    console.error('[toiletController.destroy]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { index, show, store, update, destroy, toiletValidation };
