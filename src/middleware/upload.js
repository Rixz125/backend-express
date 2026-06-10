const multer = require('multer');
const path   = require('path');
const fs     = require('fs');

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const MAX_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024; // 5 MB

/** Ensure a directory exists, creating it recursively if needed. */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** Build multer diskStorage for a given sub-folder. */
function buildStorage(subDir) {
  return multer.diskStorage({
    destination: function (req, file, cb) {
      const dest = path.join(process.env.UPLOAD_DIR || 'uploads', subDir);
      ensureDir(dest);
      cb(null, dest);
    },
    filename: function (req, file, cb) {
      const ext      = path.extname(file.originalname).toLowerCase();
      const baseName = path.basename(file.originalname, ext)
        .replace(/\s+/g, '-')
        .replace(/[^a-zA-Z0-9_-]/g, '');
      const filename = `${Date.now()}-${baseName}${ext}`;
      cb(null, filename);
    },
  });
}

/** File type filter: only JPEG/JPG/PNG allowed. */
function imageFileFilter(req, file, cb) {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', `Hanya file gambar (jpeg, jpg, png) yang diperbolehkan. Diterima: ${file.mimetype}`), false);
  }
}

// ─── Upload instances ──────────────────────────────────────────────────────────

/** For absensi proof photos */
const uploadAbsensi = multer({
  storage: buildStorage('absensi'),
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_SIZE },
});

/** For student profile photos */
const uploadSiswa = multer({
  storage: buildStorage('siswa'),
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_SIZE },
});

module.exports = { uploadAbsensi, uploadSiswa };
