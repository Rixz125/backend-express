# Backend Express — Absensi Siswa Piket Toilet

REST API backend untuk aplikasi pencatatan absensi siswa piket toilet sekolah.

## Stack

| Layer | Teknologi |
|---|---|
| Runtime | Node.js |
| Framework | Express.js 4 |
| Database | MySQL 8+ via mysql2 |
| Auth | JWT (jsonwebtoken + bcryptjs) |
| Upload | Multer |
| Export | ExcelJS + PDFKit |
| Security | Helmet, express-rate-limit |

---

## Setup

### 1. Prasyarat

- Node.js ≥ 18
- MySQL 8+

### 2. Clone & install

```bash
git clone <repo-url>
cd backend-express
npm install
```

### 3. Konfigurasi

Edit file `.env` (sudah dibuat di root project):

```
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=absensi_piket_toilet
JWT_SECRET=absensi_piket_toilet_secret_key_2024
JWT_EXPIRES_IN=24h
UPLOAD_DIR=uploads
MAX_FILE_SIZE=5242880
ALLOWED_ORIGINS=http://localhost:8000,http://127.0.0.1:8000
```

### 4. Migrasi database

```bash
npm run migrate
```

Perintah ini akan:
- Membuat database jika belum ada
- Membuat semua tabel yang diperlukan

### 5. Seed data awal

```bash
npm run seed
```

Data yang di-seed:
- 1 user admin (`admin@sekolah.com` / `admin123`)
- 1 user guru (`guru@sekolah.com` / `admin123`)
- 3 kelas
- 10 siswa
- 3 toilet
- 10 jadwal piket

### 6. Jalankan server

```bash
# Production
npm start

# Development (auto-restart)
npm run dev
```

Server berjalan di: `http://localhost:3000`

---

## Struktur Direktori

```
backend-express/
├── server.js                    # Entry point
├── .env                         # Environment variables
├── package.json
├── uploads/                     # File uploads (auto-created)
│   ├── absensi/
│   └── siswa/
└── src/
    ├── config/
    │   └── database.js          # MySQL pool
    ├── database/
    │   ├── migrate.js           # DDL migration
    │   └── seed.js              # Seed data
    ├── middleware/
    │   ├── auth.js              # JWT middleware
    │   └── upload.js            # Multer config
    ├── controllers/
    │   ├── authController.js
    │   ├── kelasController.js
    │   ├── siswaController.js
    │   ├── toiletController.js
    │   ├── jadwalPiketController.js
    │   ├── absensiController.js
    │   ├── exportController.js
    │   └── dashboardController.js
    └── routes/
        ├── index.js             # Route aggregator
        ├── auth.js
        ├── kelas.js
        ├── siswa.js
        ├── toilet.js
        ├── jadwalPiket.js
        ├── absensi.js
        ├── export.js
        └── dashboard.js
```

---

## API Reference

Base URL: `http://localhost:3000/api`

Header autentikasi (untuk endpoint protected):
```
Authorization: Bearer <token>
```

---

### Auth

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| POST | `/auth/login` | ❌ | Login, mendapat JWT token |
| GET | `/auth/me` | ✅ | Info user saat ini |
| POST | `/auth/logout` | ✅ | Logout |
| POST | `/auth/register` | ❌ | Daftarkan user baru |

**POST /auth/login**
```json
{
  "email": "admin@sekolah.com",
  "password": "admin123"
}
```
Response:
```json
{
  "success": true,
  "message": "Login berhasil.",
  "data": {
    "token": "<jwt_token>",
    "user": { "id": 1, "name": "Administrator", "email": "...", "role": "admin" }
  }
}
```

---

### Kelas

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/kelas` | Daftar semua kelas + jumlah siswa |
| GET | `/kelas/:id` | Detail kelas + daftar siswa |
| POST | `/kelas` | Tambah kelas |
| PUT | `/kelas/:id` | Update kelas |
| DELETE | `/kelas/:id` | Hapus kelas |

**POST/PUT body:**
```json
{
  "nama_kelas": "X IPA 1",
  "tingkat": "X"
}
```

---

### Siswa

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/siswa` | Daftar semua siswa (query: `search`, `kelas_id`) |
| GET | `/siswa/:id` | Detail siswa + jadwal piket |
| POST | `/siswa` | Tambah siswa (multipart/form-data, field `foto`) |
| PUT | `/siswa/:id` | Update siswa (multipart/form-data, field `foto`) |
| DELETE | `/siswa/:id` | Hapus siswa |

**POST/PUT body (form-data):**
```
nis          = 2024001
nama         = Ahmad Fauzi
kelas_id     = 1
jenis_kelamin= L
alamat       = Jl. Merdeka No. 1
no_hp        = 081234567890
foto         = <file> (opsional)
```

---

### Toilet

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/toilet` | Daftar semua toilet |
| GET | `/toilet/:id` | Detail toilet + jadwal piket |
| POST | `/toilet` | Tambah toilet |
| PUT | `/toilet/:id` | Update toilet |
| DELETE | `/toilet/:id` | Hapus toilet |

**POST/PUT body:**
```json
{
  "nama_toilet": "Toilet Putra Lantai 1",
  "lokasi": "Gedung Utama",
  "lantai": "Lantai 1",
  "keterangan": "Keterangan opsional"
}
```

---

### Jadwal Piket

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/jadwal-piket` | Daftar jadwal (query: `siswa_id`, `toilet_id`, `hari`) |
| GET | `/jadwal-piket/:id` | Detail jadwal |
| POST | `/jadwal-piket` | Tambah jadwal |
| PUT | `/jadwal-piket/:id` | Update jadwal |
| DELETE | `/jadwal-piket/:id` | Hapus jadwal |

**POST/PUT body:**
```json
{
  "siswa_id": 1,
  "toilet_id": 1,
  "hari": "Senin",
  "jam_mulai": "07:00",
  "jam_selesai": "08:00"
}
```

---

### Absensi

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/absensi` | Daftar absensi (query: `tanggal`, `dari_tanggal`, `sampai_tanggal`, `status`, `kelas_id`, `siswa_id`, `page`, `limit`) |
| GET | `/absensi/:id` | Detail absensi |
| POST | `/absensi` | Catat absensi (multipart/form-data, field `foto_bukti`) |
| PUT | `/absensi/:id` | Update absensi |
| DELETE | `/absensi/:id` | Hapus absensi |
| GET | `/absensi/statistik/summary` | Statistik (query: `bulan`, `tahun`) |
| GET | `/absensi/siswa/:siswa_id` | Riwayat absensi siswa |

**POST/PUT body (form-data):**
```
siswa_id        = 1
jadwal_piket_id = 1
tanggal         = 2024-01-15
status          = Hadir        (Hadir / Terlambat / Tidak Hadir)
keterangan      = (opsional)
foto_bukti      = <file>       (opsional)
```

---

### Export

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/export/excel` | Download Excel (.xlsx) |
| GET | `/export/pdf` | Download PDF |

Query params (opsional): `dari_tanggal`, `sampai_tanggal`, `status`, `kelas_id`

---

### Dashboard

| Method | Endpoint | Deskripsi |
|--------|----------|-----------|
| GET | `/dashboard` | Statistik ringkasan dashboard |

Response:
```json
{
  "success": true,
  "data": {
    "total_siswa": 10,
    "total_kelas": 3,
    "total_toilet": 3,
    "total_jadwal": 10,
    "statistik_kehadiran": {
      "hadir": 45,
      "terlambat": 5,
      "tidak_hadir": 10
    },
    "kehadiran_per_hari": [
      { "tanggal": "2024-01-09", "hadir": 8, "terlambat": 1, "tidak_hadir": 1, "total": 10 }
    ],
    "absensi_terbaru": [ ... ],
    "periode": { "bulan": "01", "tahun": 2024 }
  }
}
```

---

## Error Responses

Semua error mengembalikan format:
```json
{
  "success": false,
  "message": "Pesan error"
}
```

Validasi error (422):
```json
{
  "success": false,
  "errors": [
    { "field": "email", "msg": "Format email tidak valid." }
  ]
}
```

| HTTP Code | Keterangan |
|-----------|-----------|
| 200 | OK |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized (token tidak valid / kadaluarsa) |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict (duplikasi data) |
| 422 | Unprocessable Entity (validasi gagal) |
| 429 | Too Many Requests |
| 500 | Internal Server Error |
