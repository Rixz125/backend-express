// Skrip migrasi database — membuat semua tabel yang dibutuhkan aplikasi
// Jalankan sekali saat pertama kali setup: node src/database/migrate.js

require('dotenv').config();

const mysql = require('mysql2/promise');

async function migrate() {
  // Sambungkan ke MySQL tanpa menentukan database dulu,
  // agar bisa membuat database baru jika belum ada
  const connection = await mysql.createConnection({
    host:               process.env.DB_HOST || 'localhost',
    port:               parseInt(process.env.DB_PORT) || 3308,
    user:               process.env.DB_USER || 'root',
    password:           process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset:            'utf8mb4',
  });

  // Nama database diambil dari file .env
  const dbName = process.env.DB_NAME || 'db_absensi_piket_toilet';

  console.log('🔄 Memulai migrasi database...');

  try {
    // Buat database jika belum ada, gunakan encoding utf8mb4 agar mendukung semua karakter
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log(`✅ Database "${dbName}" siap.`);

    // Pilih database yang akan digunakan
    await connection.query(`USE \`${dbName}\``);

    // ─── Tabel: users — menyimpan data akun pengguna (admin / guru / siswa) ───
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(100)  NOT NULL,
        email       VARCHAR(150)  NOT NULL UNIQUE,
        password    VARCHAR(255)  NOT NULL,
        role        ENUM('admin','guru','siswa') NOT NULL DEFAULT 'guru',
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel users dibuat.');

    // ─── Tabel: kelas — menyimpan data kelas di sekolah ──────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS kelas (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        nama_kelas  VARCHAR(50)  NOT NULL,
        tingkat     VARCHAR(20)  NOT NULL,
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel kelas dibuat.');

    // ─── Tabel: siswa — menyimpan data siswa beserta kelas dan foto ──────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS siswa (
        id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        nis            VARCHAR(20)   NOT NULL UNIQUE,
        nama           VARCHAR(100)  NOT NULL,
        kelas_id       INT UNSIGNED  NOT NULL,
        jenis_kelamin  ENUM('L','P') NOT NULL,
        alamat         TEXT,
        no_hp          VARCHAR(20),
        foto           VARCHAR(255),
        created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_siswa_kelas FOREIGN KEY (kelas_id) REFERENCES kelas(id)
          ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel siswa dibuat.');

    // ─── Tabel: toilet — menyimpan data toilet yang dijadikan lokasi piket ───
    await connection.query(`
      CREATE TABLE IF NOT EXISTS toilet (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        nama_toilet  VARCHAR(100) NOT NULL,
        lokasi       VARCHAR(150),
        lantai       VARCHAR(20),
        keterangan   TEXT,
        created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel toilet dibuat.');

    // ─── Tabel: jadwal_piket — menghubungkan siswa dengan toilet dan hari piket
    await connection.query(`
      CREATE TABLE IF NOT EXISTS jadwal_piket (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        siswa_id     INT UNSIGNED  NOT NULL,
        toilet_id    INT UNSIGNED  NOT NULL,
        hari         ENUM('Senin','Selasa','Rabu','Kamis','Jumat','Sabtu') NOT NULL,
        jam_mulai    TIME          NOT NULL,
        jam_selesai  TIME          NOT NULL,
        created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_jadwal_siswa  FOREIGN KEY (siswa_id)  REFERENCES siswa(id)
          ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT fk_jadwal_toilet FOREIGN KEY (toilet_id) REFERENCES toilet(id)
          ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel jadwal_piket dibuat.');

    // ─── Tabel: absensi — mencatat kehadiran siswa saat piket toilet ─────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS absensi (
        id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        siswa_id         INT UNSIGNED  NOT NULL,
        jadwal_piket_id  INT UNSIGNED  NOT NULL,
        tanggal          DATE          NOT NULL,
        status           ENUM('Hadir','Terlambat','Tidak Hadir') NOT NULL DEFAULT 'Hadir',
        foto_bukti       VARCHAR(255),
        keterangan       TEXT,
        created_by       INT UNSIGNED  NOT NULL,
        created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_absensi_siswa   FOREIGN KEY (siswa_id)        REFERENCES siswa(id)
          ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_absensi_jadwal  FOREIGN KEY (jadwal_piket_id) REFERENCES jadwal_piket(id)
          ON UPDATE CASCADE ON DELETE RESTRICT,
        CONSTRAINT fk_absensi_user    FOREIGN KEY (created_by)      REFERENCES users(id)
          ON UPDATE CASCADE ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel absensi dibuat.');

    // ─── Tabel: activity_logs — mencatat semua aksi create/update/delete ──────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id      INT UNSIGNED  NOT NULL,
        action       VARCHAR(50)   NOT NULL,
        table_name   VARCHAR(50)   NOT NULL,
        record_id    INT UNSIGNED,
        data_before  JSON,
        data_after   JSON,
        created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_log_user FOREIGN KEY (user_id) REFERENCES users(id)
          ON UPDATE CASCADE ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Tabel activity_logs dibuat.');

    console.log('\n🎉 Migrasi selesai!');
  } catch (err) {
    console.error('❌ Migrasi gagal:', err.message);
    throw err;
  } finally {
    // Tutup koneksi setelah selesai
    await connection.end();
  }
}

// Jalankan fungsi migrasi, keluar dengan kode error jika gagal
migrate().catch(() => process.exit(1));
