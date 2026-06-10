const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const db = require('../config/database');

/** Build query filters shared by both export handlers. */
function buildFilters(query) {
  const { dari_tanggal, sampai_tanggal, status, kelas_id } = query;
  let sql = `
    SELECT
      a.tanggal,
      a.status,
      a.keterangan,
      s.nis,
      s.nama        AS nama_siswa,
      k.nama_kelas,
      k.tingkat,
      t.nama_toilet,
      t.lokasi,
      jp.hari,
      jp.jam_mulai,
      jp.jam_selesai
    FROM absensi a
    JOIN siswa        s  ON s.id  = a.siswa_id
    JOIN kelas        k  ON k.id  = s.kelas_id
    JOIN jadwal_piket jp ON jp.id = a.jadwal_piket_id
    JOIN toilet       t  ON t.id  = jp.toilet_id
    WHERE 1=1
  `;
  const params = [];

  if (dari_tanggal)    { sql += ' AND a.tanggal >= ?'; params.push(dari_tanggal); }
  if (sampai_tanggal)  { sql += ' AND a.tanggal <= ?'; params.push(sampai_tanggal); }
  if (status)          { sql += ' AND a.status = ?';   params.push(status); }
  if (kelas_id)        { sql += ' AND k.id = ?';       params.push(kelas_id); }

  sql += ' ORDER BY a.tanggal ASC, s.nama ASC';
  return { sql, params };
}

function formatDate(dateVal) {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
}

// ─── GET /api/export/excel ────────────────────────────────────────────────────
async function exportExcel(req, res) {
  try {
    const { sql, params } = buildFilters(req.query);
    const [rows] = await db.query(sql, params);

    const workbook  = new ExcelJS.Workbook();
    workbook.creator = 'Sistem Absensi Piket Toilet';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Absensi Piket Toilet');

    // ── Title rows ──────────────────────────────────────────────────────────
    sheet.mergeCells('A1:L1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'LAPORAN ABSENSI PIKET TOILET';
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    titleCell.font = { bold: true, size: 14 };
    sheet.getRow(1).height = 24;

    sheet.mergeCells('A2:L2');
    const subTitleCell = sheet.getCell('A2');
    subTitleCell.value = 'SMA / SMK Negeri - Sistem Absensi Piket Toilet';
    subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    subTitleCell.font = { italic: true, size: 11 };
    sheet.getRow(2).height = 18;

    sheet.addRow([]); // spacer row 3

    // ── Header row ──────────────────────────────────────────────────────────
    const headerRow = sheet.addRow([
      'No', 'Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Toilet',
      'Lokasi', 'Hari', 'Jam Mulai', 'Jam Selesai', 'Status', 'Keterangan',
    ]);
    headerRow.height = 22;

    const headerFill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F3864' },
    };

    headerRow.eachCell(cell => {
      cell.fill = headerFill;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = {
        top:    { style: 'thin' },
        left:   { style: 'thin' },
        bottom: { style: 'thin' },
        right:  { style: 'thin' },
      };
    });

    // ── Data rows ────────────────────────────────────────────────────────────
    const statusColor = {
      Hadir:         'FFD9EAD3',
      Terlambat:     'FFFFF2CC',
      'Tidak Hadir': 'FFFCE8E8',
    };

    rows.forEach((r, idx) => {
      const dataRow = sheet.addRow([
        idx + 1,
        formatDate(r.tanggal),
        r.nis,
        r.nama_siswa,
        `${r.tingkat} - ${r.nama_kelas}`,
        r.nama_toilet,
        r.lokasi || '',
        r.hari,
        r.jam_mulai,
        r.jam_selesai,
        r.status,
        r.keterangan || '',
      ]);

      const fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: statusColor[r.status] || 'FFFFFFFF' },
      };

      dataRow.eachCell({ includeEmpty: true }, cell => {
        cell.fill = fill;
        cell.alignment = { vertical: 'middle', wrapText: true };
        cell.border = {
          top:    { style: 'thin', color: { argb: 'FFCCCCCC' } },
          left:   { style: 'thin', color: { argb: 'FFCCCCCC' } },
          bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
          right:  { style: 'thin', color: { argb: 'FFCCCCCC' } },
        };
      });
    });

    // ── Column widths ────────────────────────────────────────────────────────
    const colWidths = [5, 18, 14, 25, 16, 22, 18, 10, 10, 12, 14, 25];
    sheet.columns.forEach((col, i) => { col.width = colWidths[i] || 15; });

    // ── Summary rows ─────────────────────────────────────────────────────────
    sheet.addRow([]);
    sheet.addRow(['Total Data', rows.length, '', '', '', '', '', '', '', '', '', '']);

    const hadir      = rows.filter(r => r.status === 'Hadir').length;
    const terlambat  = rows.filter(r => r.status === 'Terlambat').length;
    const tidakHadir = rows.filter(r => r.status === 'Tidak Hadir').length;

    sheet.addRow(['Hadir',       hadir]);
    sheet.addRow(['Terlambat',   terlambat]);
    sheet.addRow(['Tidak Hadir', tidakHadir]);

    // ── Response headers ─────────────────────────────────────────────────────
    const filename = `absensi-piket-toilet-${Date.now()}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[exportController.exportExcel]', err);
    return res.status(500).json({ success: false, message: 'Gagal mengekspor Excel.' });
  }
}

// ─── GET /api/export/pdf ──────────────────────────────────────────────────────
async function exportPDF(req, res) {
  try {
    const { sql, params } = buildFilters(req.query);
    const [rows] = await db.query(sql, params);

    const filename = `absensi-piket-toilet-${Date.now()}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    doc.pipe(res);

    // ── Title ────────────────────────────────────────────────────────────────
    doc.fontSize(16).font('Helvetica-Bold')
       .text('LAPORAN ABSENSI PIKET TOILET', { align: 'center' });
    doc.fontSize(11).font('Helvetica')
       .text('SMA / SMK Negeri - Sistem Absensi Piket Toilet', { align: 'center' });
    doc.moveDown(0.5);
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, { align: 'right' });
    doc.moveDown(0.5);

    // ── Separator ────────────────────────────────────────────────────────────
    doc.moveTo(40, doc.y).lineTo(doc.page.width - 40, doc.y).stroke();
    doc.moveDown(0.5);

    // ── Table headers ─────────────────────────────────────────────────────────
    const startX    = 40;
    const colWidths = [25, 75, 60, 120, 80, 100, 55, 60, 65, 70, 80];
    const headers   = ['No', 'Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Toilet', 'Hari', 'Jam Mulai', 'Jam Selesai', 'Status', 'Keterangan'];
    const rowHeight = 18;
    let   y         = doc.y;

    function drawRow(data, isHeader = false) {
      let x = startX;
      const bg = isHeader ? [31, 56, 100] : [255, 255, 255];

      // Background
      data.forEach((cell, i) => {
        doc.save()
           .rect(x, y, colWidths[i], rowHeight)
           .fillAndStroke(isHeader ? '#1F3864' : '#FFFFFF', '#888888');
        doc.restore();
        x += colWidths[i];
      });

      // Text
      x = startX;
      data.forEach((cell, i) => {
        doc.save()
           .fontSize(isHeader ? 8 : 7.5)
           .font(isHeader ? 'Helvetica-Bold' : 'Helvetica')
           .fillColor(isHeader ? '#FFFFFF' : '#000000')
           .text(String(cell ?? ''), x + 2, y + 3, {
             width:    colWidths[i] - 4,
             height:   rowHeight - 4,
             ellipsis: true,
             lineBreak: false,
           });
        doc.restore();
        x += colWidths[i];
      });

      y += rowHeight;

      // New page check
      if (y + rowHeight > doc.page.height - 60) {
        doc.addPage({ size: 'A4', layout: 'landscape' });
        y = 40;
        drawRow(headers, true);
      }
    }

    drawRow(headers, true);

    rows.forEach((r, idx) => {
      drawRow([
        idx + 1,
        formatDate(r.tanggal),
        r.nis,
        r.nama_siswa,
        `${r.tingkat} - ${r.nama_kelas}`,
        r.nama_toilet,
        r.hari,
        r.jam_mulai,
        r.jam_selesai,
        r.status,
        r.keterangan || '',
      ]);
    });

    doc.moveDown(1);
    doc.fontSize(9).font('Helvetica')
       .text(`Total: ${rows.length} record(s)`, 40);

    doc.end();
  } catch (err) {
    console.error('[exportController.exportPDF]', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, message: 'Gagal mengekspor PDF.' });
    }
  }
}

module.exports = { exportExcel, exportPDF };
