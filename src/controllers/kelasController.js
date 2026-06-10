const { body, param, validationResult } = require('express-validator');
const db = require('../config/database');

// ─── Validation ────────────────────────────────────────────────────────────────
const kelasValidation = [
  body('nama_kelas').trim().notEmpty().withMessage('Nama kelas wajib diisi.').isLength({ max: 50 }),
  body('tingkat').trim().notEmpty().withMessage('Tingkat kelas wajib diisi.').isLength({ max: 20 }),
];

// ─── GET /api/kelas ────────────────────────────────────────────────────────────
async function index(req, res) {
  try {
    const [rows] = await db.query(`
      SELECT k.*,
             COUNT(s.id) AS jumlah_siswa
      FROM kelas k
      LEFT JOIN siswa s ON s.kelas_id = k.id
      GROUP BY k.id
      ORDER BY k.tingkat ASC, k.nama_kelas ASC
    `);
    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error('[kelasController.index]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/kelas/:id ────────────────────────────────────────────────────────
async function show(req, res) {
  const { id } = req.params;
  try {
    const [kelasRows] = await db.query('SELECT * FROM kelas WHERE id = ? LIMIT 1', [id]);
    if (kelasRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Kelas tidak ditemukan.' });
    }

    const [siswaRows] = await db.query(
      'SELECT id, nis, nama, jenis_kelamin, no_hp, foto FROM siswa WHERE kelas_id = ? ORDER BY nama ASC',
      [id]
    );

    return res.json({
      success: true,
      data: { ...kelasRows[0], siswa: siswaRows },
    });
  } catch (err) {
    console.error('[kelasController.show]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── POST /api/kelas ───────────────────────────────────────────────────────────
async function store(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { nama_kelas, tingkat } = req.body;

  try {
    // Check for duplicate
    const [dup] = await db.query(
      'SELECT id FROM kelas WHERE nama_kelas = ? AND tingkat = ? LIMIT 1',
      [nama_kelas, tingkat]
    );
    if (dup.length > 0) {
      return res.status(409).json({ success: false, message: 'Nama kelas untuk tingkat ini sudah ada.' });
    }

    const [result] = await db.query(
      'INSERT INTO kelas (nama_kelas, tingkat) VALUES (?, ?)',
      [nama_kelas, tingkat]
    );
    const [newRow] = await db.query('SELECT * FROM kelas WHERE id = ?', [result.insertId]);
    return res.status(201).json({ success: true, message: 'Kelas berhasil ditambahkan.', data: newRow[0] });
  } catch (err) {
    console.error('[kelasController.store]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── PUT /api/kelas/:id ────────────────────────────────────────────────────────
async function update(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { id } = req.params;
  const { nama_kelas, tingkat } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM kelas WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Kelas tidak ditemukan.' });
    }

    // Check duplicate (excluding current)
    const [dup] = await db.query(
      'SELECT id FROM kelas WHERE nama_kelas = ? AND tingkat = ? AND id != ? LIMIT 1',
      [nama_kelas, tingkat, id]
    );
    if (dup.length > 0) {
      return res.status(409).json({ success: false, message: 'Nama kelas untuk tingkat ini sudah ada.' });
    }

    await db.query('UPDATE kelas SET nama_kelas = ?, tingkat = ? WHERE id = ?', [nama_kelas, tingkat, id]);
    const [updated] = await db.query('SELECT * FROM kelas WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Kelas berhasil diperbarui.', data: updated[0] });
  } catch (err) {
    console.error('[kelasController.update]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── DELETE /api/kelas/:id ─────────────────────────────────────────────────────
async function destroy(req, res) {
  const { id } = req.params;

  try {
    const [existing] = await db.query('SELECT * FROM kelas WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Kelas tidak ditemukan.' });
    }

    // Check if kelas has siswa
    const [siswaRows] = await db.query('SELECT COUNT(*) AS cnt FROM siswa WHERE kelas_id = ?', [id]);
    if (siswaRows[0].cnt > 0) {
      return res.status(409).json({
        success: false,
        message: `Kelas tidak dapat dihapus karena masih memiliki ${siswaRows[0].cnt} siswa.`,
      });
    }

    await db.query('DELETE FROM kelas WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Kelas berhasil dihapus.' });
  } catch (err) {
    console.error('[kelasController.destroy]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { index, show, store, update, destroy, kelasValidation };
