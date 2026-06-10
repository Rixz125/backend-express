// Skrip seed — mengisi data awal ke database (akun, kelas, siswa, toilet, jadwal)
// Jalankan setelah migrate: node src/database/seed.js

require('dotenv').config();

const mysql  = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function seed() {
  // Buat koneksi langsung ke database yang sudah dibuat saat migrate
  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT) || 3308,
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'db_absensi_piket_toilet',
    charset:  'utf8mb4',
  });

  console.log('🌱 Memulai seeding database...');

  try {
    // Gunakan transaksi agar semua data masuk atau tidak sama sekali
    await connection.beginTransaction();

    // ─── Data akun pengguna ───────────────────────────────────────────────────
    // Hash password sebelum disimpan ke database untuk keamanan
    const hashedAdmin = await bcrypt.hash('admin123', 12);
    const hashedSiswa = await bcrypt.hash('siswa123', 12);

    // INSERT IGNORE — abaikan jika email sudah ada (aman dijalankan ulang)
    await connection.query(`
      INSERT IGNORE INTO users (name, email, password, role) VALUES
        ('Administrator', 'admin@sekolah.com', ?, 'admin'),
        ('Ahmad Fauzi',   'siswa@sekolah.com', ?, 'siswa')
    `, [hashedAdmin, hashedSiswa]);
    console.log('✅ Akun pengguna di-seed.');

    // ─── Data kelas ───────────────────────────────────────────────────────────
    await connection.query(`
      INSERT IGNORE INTO kelas (nama_kelas, tingkat) VALUES
        ('X IPA 1',   'X'),
        ('XI IPS 2',  'XI'),
        ('XII IPA 3', 'XII')
    `);
    console.log('✅ Kelas di-seed.');

    // Ambil ID kelas yang baru saja dibuat untuk dipakai di tabel siswa
    const [kelasRows]   = await connection.query('SELECT id FROM kelas ORDER BY id ASC LIMIT 3');
    const [k1, k2, k3]  = kelasRows;

    // ─── Data siswa — 10 siswa contoh tersebar di 3 kelas ────────────────────
    const siswaData = [
      ['2024001', 'Ahmad Fauzi',     k1.id, 'L', 'Jl. Merdeka No. 1',       '081234567890'],
      ['2024002', 'Siti Rahayu',     k1.id, 'P', 'Jl. Sudirman No. 5',      '081234567891'],
      ['2024003', 'Budi Prasetyo',   k1.id, 'L', 'Jl. Diponegoro No. 10',   '081234567892'],
      ['2024004', 'Dewi Lestari',    k2.id, 'P', 'Jl. Gatot Subroto No. 3', '081234567893'],
      ['2024005', 'Eko Wahyudi',     k2.id, 'L', 'Jl. Ahmad Yani No. 7',    '081234567894'],
      ['2024006', 'Fitri Handayani', k2.id, 'P', 'Jl. Imam Bonjol No. 2',   '081234567895'],
      ['2024007', 'Gilang Ramadhan', k3.id, 'L', 'Jl. Veteran No. 11',      '081234567896'],
      ['2024008', 'Heni Susanti',    k3.id, 'P', 'Jl. Gajah Mada No. 8',    '081234567897'],
      ['2024009', 'Indra Kusuma',    k3.id, 'L', 'Jl. Hayam Wuruk No. 4',   '081234567898'],
      ['2024010', 'Jihan Aulia',     k3.id, 'P', 'Jl. Raya Bogor No. 15',   '081234567899'],
    ];

    for (const [nis, nama, kelas_id, jenis_kelamin, alamat, no_hp] of siswaData) {
      await connection.query(
        `INSERT IGNORE INTO siswa (nis, nama, kelas_id, jenis_kelamin, alamat, no_hp) VALUES (?, ?, ?, ?, ?, ?)`,
        [nis, nama, kelas_id, jenis_kelamin, alamat, no_hp]
      );
    }
    console.log('✅ Data siswa di-seed (10 siswa).');

    // ─── Data toilet — 3 lokasi toilet di sekolah ────────────────────────────
    await connection.query(`
      INSERT IGNORE INTO toilet (nama_toilet, lokasi, lantai, keterangan) VALUES
        ('Toilet Putra Lantai 1', 'Gedung Utama',   'Lantai 1', 'Toilet untuk siswa putra di gedung utama'),
        ('Toilet Putri Lantai 1', 'Gedung Utama',   'Lantai 1', 'Toilet untuk siswa putri di gedung utama'),
        ('Toilet Umum Lantai 2',  'Gedung Samping', 'Lantai 2', 'Toilet umum di gedung samping')
    `);
    console.log('✅ Data toilet di-seed.');

    // Ambil ID siswa dan toilet untuk membuat jadwal piket
    const [siswaRows]  = await connection.query('SELECT id FROM siswa  ORDER BY id ASC');
    const [toiletRows] = await connection.query('SELECT id FROM toilet ORDER BY id ASC');

    // ─── Data jadwal piket — setiap siswa dapat 1 jadwal ─────────────────────
    // Jadwal dibagi bergilir: hari Senin–Jumat, toilet diputar merata
    const hariList = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
    for (let i = 0; i < siswaRows.length; i++) {
      const siswaId  = siswaRows[i].id;
      const toiletId = toiletRows[i % toiletRows.length].id;
      const hari     = hariList[i % hariList.length];
      await connection.query(
        `INSERT IGNORE INTO jadwal_piket (siswa_id, toilet_id, hari, jam_mulai, jam_selesai) VALUES (?, ?, ?, '07:00:00', '08:00:00')`,
        [siswaId, toiletId, hari]
      );
    }
    console.log('✅ Jadwal piket di-seed.');

    // Simpan semua perubahan ke database
    await connection.commit();

    console.log('\n🎉 Seeding selesai!');
    console.log('───────────────────────────────────────');
    console.log('Admin → admin@sekolah.com / admin123');
    console.log('Siswa → siswa@sekolah.com / siswa123');
    console.log('───────────────────────────────────────');
  } catch (err) {
    // Batalkan semua perubahan jika ada error
    await connection.rollback();
    console.error('❌ Seeding gagal:', err.message);
    throw err;
  } finally {
    // Tutup koneksi setelah selesai
    await connection.end();
  }
}

// Jalankan fungsi seed, keluar dengan kode error jika gagal
seed().catch(() => process.exit(1));
