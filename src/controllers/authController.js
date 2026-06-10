const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');

// ─── Validation rules ──────────────────────────────────────────────────────────
const loginValidation = [
  body('email')
    .isEmail().withMessage('Format email tidak valid.')
    .toLowerCase()   // hanya lowercase, TIDAK mengubah domain
    .trim(),
  body('password').notEmpty().withMessage('Password wajib diisi.'),
];

const registerValidation = [
  body('name').trim().notEmpty().withMessage('Nama wajib diisi.').isLength({ max: 100 }),
  body('email')
    .isEmail().withMessage('Format email tidak valid.')
    .toLowerCase()
    .trim(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password minimal 6 karakter.'),
  body('role')
    .optional()
    .isIn(['admin', 'guru', 'siswa'])
    .withMessage('Role harus admin, guru, atau siswa.'),
];

// ─── Helpers ───────────────────────────────────────────────────────────────────
function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

function sanitizeUser(user) {
  const { password, ...safe } = user;
  return safe;
}

// ─── Controllers ───────────────────────────────────────────────────────────────

/** POST /api/auth/login */
async function login(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { email, password } = req.body;

  try {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }

    const token = generateToken(user);
    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: { token, user: sanitizeUser(user) },
    });
  } catch (err) {
    console.error('[authController.login]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

/** GET /api/auth/me  (protected) */
async function me(req, res) {
  try {
    const [rows] = await db.query('SELECT id, name, email, role, created_at FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }
    return res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('[authController.me]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

/** POST /api/auth/logout  (protected) */
function logout(req, res) {
  // JWT is stateless; client must discard the token.
  return res.json({ success: true, message: 'Logout berhasil.' });
}

/** POST /api/auth/register */
async function register(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const { name, email, password, role = 'siswa' } = req.body;

  try {
    // Check duplicate email
    const [exists] = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (exists.length > 0) {
      return res.status(409).json({ success: false, message: 'Email sudah terdaftar.' });
    }

    const hashed = await bcrypt.hash(password, 12);
    const [result] = await db.query(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email, hashed, role]
    );

    const [newUser] = await db.query('SELECT id, name, email, role, created_at FROM users WHERE id = ?', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil.',
      data: newUser[0],
    });
  } catch (err) {
    console.error('[authController.register]', err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server.' });
  }
}

module.exports = { login, me, logout, register, loginValidation, registerValidation };
