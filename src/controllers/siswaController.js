const { body, validationResult } = require('express-validator');
const path = require('path');
const fs   = require('fs');
const db   = require('../config/database');

// ─── Validation ────────────────────────────────────────────────────────────────
const siswaValidation = [
  body('nis').trim().notEmpty().withMessage('NIS wajib diisi.').isLength({ max: 20 }),
  body('nama').trim().notEmpty().withMessage('Nama wajib diisi.').isLength({ max: 100 }),
  body('kelas_id').isInt({ min: 1 }).withMessage('Kelas wajib dipilih.'),
  body('jenis_kelamin').isIn(['L', 'P']).withMessage('Jenis kelamin harus L atau P.'),
  body('alamat').optional().trim(),
  body('no_hp').optional().trim().isLength({ max: 20 }),
];

const siswaUpdateValidation = [
  body('nis').optional().trim().notEmpty().withMessage('NIS tidak boleh kosong.').isLength({ max: 20 }),
  body('nama').optional().trim().notEmpty().withMessage('Nama tidak boleh kosong.').isLength({ max: 100 }),
  body('kelas_id').optional().isInt({ min: 1 }).withMessage('Kelas tidak valid.'),
  body('jenis_kelamin').optional().isIn(['L', 'P']).withMessage('Jenis kelamin harus L atau P.'),
  body('alamat').optional().trim(),
  body('no_hp').optional().trim().isLength({ max: 20 }),
];

function getFotoUrl(req, foto) {
  if (!foto) return null;
  return `${req.protocol}://${req.get('host')}/uploads/siswa/${path.basename(foto)}`;
}

// ─── GET /api/siswa ────────────────────────────────────────────────────────────
async function index(req, res) {
  const { search, kelas_id } = req.query;

  try {
    let sql = `
      SELECT s.*, k.nama_kelas, k.tingkat
      FROM siswa s
      JOIN kelas k ON k.id = s.kelas_id
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      sql += ' AND (s.nama LIKE ? OR s.nis LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    if (kelas_id) {
      sql += ' AND s.kelas_id = ?';
      params.push(kelas_id);
    }
    sql += ' ORDER BY s.nama ASC';

    const [rows] = await db.query(sql, params);
    const data = rows.map(r => ({
      ...r,
      foto_url: r.foto ? `${req.protocol}://${req.get('host')}/uploads/siswa/${path.basename(r.foto)}` : null,
    }));
    return res.json({ success: true, total: data.length, data });
  } catch (err) {
    console.error('[siswaController.index]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── GET /api/siswa/:id ────────────────────────────────────────────────────────
async function show(req, res) {
  const { id } = req.params;

  try {
    const [rows] = await db.query(`
      SELECT s.*, k.nama_kelas, k.tingkat
      FROM siswa s
      JOIN kelas k ON k.id = s.kelas_id
      WHERE s.id = ? LIMIT 1
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    const [jadwal] = await db.query(`
      SELECT jp.*, t.nama_toilet, t.lokasi, t.lantai
      FROM jadwal_piket jp
      JOIN toilet t ON t.id = jp.toilet_id
      WHERE jp.siswa_id = ?
      ORDER BY FIELD(jp.hari,'Senin','Selasa','Rabu','Kamis','Jumat','Sabtu')
    `, [id]);

    const siswa = rows[0];
    siswa.foto_url = siswa.foto
      ? `${req.protocol}://${req.get('host')}/uploads/siswa/${path.basename(siswa.foto)}`
      : null;

    return res.json({ success: true, data: { ...siswa, jadwal_piket: jadwal } });
  } catch (err) {
    console.error('[siswaController.show]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── POST /api/siswa ───────────────────────────────────────────────────────────
async function store(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    // Remove uploaded file if validation fails
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { nis, nama, kelas_id, jenis_kelamin, alamat, no_hp } = req.body;
  const foto = req.file ? req.file.filename : null;

  try {
    // Check kelas exists
    const [kelasRows] = await db.query('SELECT id FROM kelas WHERE id = ? LIMIT 1', [kelas_id]);
    if (kelasRows.length === 0) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Kelas tidak ditemukan.' });
    }

    // Check duplicate NIS
    const [dup] = await db.query('SELECT id FROM siswa WHERE nis = ? LIMIT 1', [nis]);
    if (dup.length > 0) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(409).json({ success: false, message: 'NIS sudah terdaftar.' });
    }

    const [result] = await db.query(
      'INSERT INTO siswa (nis, nama, kelas_id, jenis_kelamin, alamat, no_hp, foto) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [nis, nama, kelas_id, jenis_kelamin, alamat || null, no_hp || null, foto]
    );

    const [newRow] = await db.query(`
      SELECT s.*, k.nama_kelas, k.tingkat FROM siswa s JOIN kelas k ON k.id = s.kelas_id WHERE s.id = ?
    `, [result.insertId]);

    const siswa = newRow[0];
    siswa.foto_url = foto ? `${req.protocol}://${req.get('host')}/uploads/siswa/${foto}` : null;

    return res.status(201).json({ success: true, message: 'Siswa berhasil ditambahkan.', data: siswa });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('[siswaController.store]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── PUT /api/siswa/:id ────────────────────────────────────────────────────────
async function update(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { id } = req.params;
  const { nis, nama, kelas_id, jenis_kelamin, alamat, no_hp } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM siswa WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    const current = existing[0];

    // Duplicate NIS check (exclude current)
    if (nis && nis !== current.nis) {
      const [dup] = await db.query('SELECT id FROM siswa WHERE nis = ? AND id != ? LIMIT 1', [nis, id]);
      if (dup.length > 0) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(409).json({ success: false, message: 'NIS sudah terdaftar.' });
      }
    }

    const updatedFoto = req.file ? req.file.filename : current.foto;

    // Remove old photo if replaced
    if (req.file && current.foto) {
      const oldPath = path.join(__dirname, '../../uploads', 'siswa', path.basename(current.foto));
      fs.unlink(oldPath, () => {});
    }

    await db.query(
      `UPDATE siswa SET
        nis           = COALESCE(?, nis),
        nama          = COALESCE(?, nama),
        kelas_id      = COALESCE(?, kelas_id),
        jenis_kelamin = COALESCE(?, jenis_kelamin),
        alamat        = COALESCE(?, alamat),
        no_hp         = COALESCE(?, no_hp),
        foto          = ?
       WHERE id = ?`,
      [nis || null, nama || null, kelas_id || null, jenis_kelamin || null, alamat || null, no_hp || null, updatedFoto, id]
    );

    const [updated] = await db.query(
      'SELECT s.*, k.nama_kelas, k.tingkat FROM siswa s JOIN kelas k ON k.id = s.kelas_id WHERE s.id = ?',
      [id]
    );
    const siswa = updated[0];
    siswa.foto_url = siswa.foto
      ? `${req.protocol}://${req.get('host')}/uploads/siswa/${path.basename(siswa.foto)}`
      : null;

    return res.json({ success: true, message: 'Siswa berhasil diperbarui.', data: siswa });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    console.error('[siswaController.update]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

// ─── DELETE /api/siswa/:id ─────────────────────────────────────────────────────
async function destroy(req, res) {
  const { id } = req.params;

  try {
    const [existing] = await db.query('SELECT * FROM siswa WHERE id = ? LIMIT 1', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    }

    // Check absensi records
    const [absensiRows] = await db.query('SELECT COUNT(*) AS cnt FROM absensi WHERE siswa_id = ?', [id]);
    if (absensiRows[0].cnt > 0) {
      return res.status(409).json({
        success: false,
        message: `Siswa tidak dapat dihapus karena memiliki ${absensiRows[0].cnt} data absensi.`,
      });
    }

    // Remove foto if exists
    const siswa = existing[0];
    if (siswa.foto) {
      const fotoPath = path.join(__dirname, '../../uploads', 'siswa', path.basename(siswa.foto));
      fs.unlink(fotoPath, () => {});
    }

    await db.query('DELETE FROM siswa WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Siswa berhasil dihapus.' });
  } catch (err) {
    console.error('[siswaController.destroy]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { index, show, store, update, destroy, siswaValidation, siswaUpdateValidation };
