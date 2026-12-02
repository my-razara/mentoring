/**
 * Dashboard Mentoring Ashabul Istiqomah
 * Backend Google Apps Script (database: Google Spreadsheet)
 *
 * Tampilan ada di GitHub (repo mentoring), file ini cuma API ke spreadsheet.
 * 1. Paste file ini ke Code.gs di Apps Script spreadsheet mentoring
 * 2. Hapus file HTML "Index" dari project Apps Script (udah nggak dipakai)
 * 3. Project Settings > Script Properties > tambah KODE_PENGURUS (kode rahasia)
 *    Jalankan setupSpreadsheet() sekali kalau sheet belum lengkap
 * 4. Deploy > New deployment > Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy URL /exec-nya ke config.js di repo GitHub
 */

// Kode pengurus TIDAK ditulis di file ini supaya aman walau repo publik.
// Simpan di Apps Script: Project Settings (ikon gerigi) > Script Properties >
// Add script property, nama: KODE_PENGURUS, nilai: kode rahasia kalian.

const SHEETS = {
  program: 'Program',
  rundown: 'Rundown',
  persiapan: 'Persiapan',
  anggota: 'Anggota',
  profil: 'Profil',
  catatan: 'Catatan',
  dokumentasi: 'Dokumentasi',
  keuangan: 'Keuangan',
  form: 'Form',
  jawaban: 'Jawaban',
  notif: 'Notif',
  usulan: 'Usulan',
  hadir: 'Kehadiran'
};

const HEADERS = {
  Program: ['ID', 'Nama Program', 'Kategori', 'Tanggal Mulai', 'Tanggal Selesai', 'Waktu', 'Lokasi', 'Penanggung Jawab', 'Status', 'Tujuan', 'Catatan', 'Diupdate'],
  Rundown: ['ID', 'ID Program', 'Mulai', 'Selesai', 'Kegiatan', 'PIC', 'Keterangan'],
  Persiapan: ['ID', 'ID Program', 'Item', 'PIC', 'Deadline', 'Selesai'],
  Anggota: ['Nama', 'Peran', 'Kontak', 'Aktif', 'Urutan', 'Foto'],
  Profil: ['ID', 'Bagian', 'Judul', 'Isi', 'Urutan'],
  Catatan: ['ID', 'Tanggal', 'Judul', 'Isi', 'Pencatat', 'ID Program'],
  Dokumentasi: ['ID', 'ID Program', 'Judul', 'Link', 'Tanggal', 'Jenis', 'File'],
  Keuangan: ['ID', 'Tanggal', 'Kas', 'Jenis', 'Keterangan', 'Jumlah'],
  Form: ['ID', 'Judul', 'Deskripsi', 'Pertanyaan', 'Status', 'Tenggat', 'Dibuat', 'Wajib'],
  Jawaban: ['ID', 'ID Form', 'Waktu', 'Isi'],
  Notif: ['Token', 'Kota', 'Kategori', 'Diupdate'],
  Usulan: ['ID', 'Waktu', 'Nama', 'Kegiatan', 'Kategori', 'Tanggal', 'Jam', 'Lokasi', 'PJ', 'Detail', 'Status', 'ID Program'],
  Kehadiran: ['ID', 'ID Program', 'Nama', 'RSVP', 'Hadir', 'Waktu', 'Cara']
};

const TIPE_SOAL = ['singkat', 'paragraf', 'pilihan', 'centang', 'tanggal'];

const BAGIAN_LIST = ['Identitas', 'Pengertian', 'Tujuan', 'Program Kerja / Kegiatan Sosial'];

const KAS_LIST = ['Kas Mentoring', 'Kas Yatim'];
const JENIS_LIST = ['Masuk', 'Keluar'];

const STATUS_LIST = ['Rencana', 'Persiapan', 'Berjalan', 'Selesai', 'Batal'];
const KATEGORI_LIST = ['Mentoring Rutin', 'Olahraga', 'Nongkrong', 'Milad', 'Sosial', 'Keagamaan', 'Lainnya'];

/* ============================ API ============================ */
/*
 * Tampilan dashboard sekarang di GitHub Pages. Apps Script cuma jadi API:
 * - GET  ?action=getData           -> ambil semua data
 * - POST {fn, args} (text/plain)   -> jalanin satu fungsi dari daftar API_FUNGSI
 * Deploy sebagai Web app: Execute as Me, Who has access: Anyone.
 */

const API_FUNGSI = [
  'getData', 'cekKode',
  'simpanProgram', 'ubahStatus', 'hapusProgram',
  'simpanRundown', 'hapusRundown',
  'simpanPersiapan', 'togglePersiapan', 'hapusPersiapan',
  'simpanAnggota', 'hapusAnggota',
  'simpanProfil', 'hapusProfil',
  'simpanCatatan', 'hapusCatatan',
  'simpanKeuangan', 'hapusKeuangan',
  'simpanDokumentasi', 'hapusDokumentasi',
  'simpanForm', 'hapusForm', 'kirimJawaban',
  'daftarNotif', 'hapusNotif', 'tesNotif',
  'mulaiUnggah', 'unggahPotong', 'catatUnggahan',
  'kirimUsulan', 'statusUsulan', 'hapusUsulan',
  'rsvp', 'absen', 'absenManual', 'kunciHadir', 'gantiFotoSaya'
];

// fungsi yang nggak ngubah data dashboard (cache nggak perlu dibuang)
const TANPA_BUANG_CACHE = ['getData', 'cekKode', 'daftarNotif', 'hapusNotif', 'tesNotif', 'mulaiUnggah', 'unggahPotong', 'kunciHadir'];

function _json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function _jalankan(fn, args, kode) {
  if (API_FUNGSI.indexOf(fn) === -1) throw new Error('Fungsi ' + fn + ' tidak tersedia.');
  const f = globalThis[fn];
  if (typeof f !== 'function') throw new Error('Fungsi ' + fn + ' belum ada di Code.gs.');
  // fungsi yang ngubah data: buang cache dulu biar hasil yang dikirim balik selalu terbaru
  if (TANPA_BUANG_CACHE.indexOf(fn) === -1) _hapusCache();
  return _saring(f.apply(null, Array.isArray(args) ? args : []), kode);
}

/**
 * Nomor kontak anggota cuma dikirim ke pengurus yang kodenya benar.
 * Kode kosong nggak dihitung sebagai percobaan salah; kode terisi tetap
 * lewat batas percobaan, jadi jalur ini nggak bisa dipakai buat nebak kode.
 */
function _saring(data, kode) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.anggota)) return data;
  let boleh = false;
  if (String(kode || '').trim()) {
    try { boleh = _cocok(kode); } catch (e) { boleh = false; }
  }
  if (boleh) return data;
  const salin = {};
  Object.keys(data).forEach(function (k) { salin[k] = data[k]; });
  if (Array.isArray(data.jawaban)) salin.jawaban = [];
  salin.anggota = data.anggota.map(function (a) {
    const b = {};
    Object.keys(a).forEach(function (k) { if (k !== 'Kontak') b[k] = a[k]; });
    return b;
  });
  return salin;
}

function doGet(e) {
  try {
    const fn = (e && e.parameter && e.parameter.action) || 'getData';
    if (fn !== 'getData') throw new Error('GET cuma buat getData.');
    return _json({ ok: true, data: _saring(getData(), '') });
  } catch (err) {
    return _json({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return _json({ ok: true, data: _jalankan(body.fn, body.args, body.kode) });
  } catch (err) {
    return _json({ ok: false, error: err.message || String(err) });
  }
}

/* ============================ SETUP ============================ */

function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  _migrasiProfil(ss);

  Object.keys(HEADERS).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]])
      .setFontWeight('bold').setBackground('#1E6F5C').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  });

  // format kolom waktu & tanggal sebagai teks biar ga diubah-ubah Sheets
  const prog = ss.getSheetByName(SHEETS.program);
  prog.getRange('D2:F').setNumberFormat('@');
  ss.getSheetByName(SHEETS.rundown).getRange('C2:D').setNumberFormat('@');
  ss.getSheetByName(SHEETS.persiapan).getRange('E2:E').setNumberFormat('@');

  // dropdown status & kategori
  prog.getRange('C2:C').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(KATEGORI_LIST, true).build());
  prog.getRange('I2:I').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUS_LIST, true).build());

  // contoh data kalau masih kosong
  if (prog.getLastRow() < 2) {
    const p1 = 'PRG-' + Date.now().toString(36);
    const p2 = 'PRG-' + (Date.now() + 1).toString(36);
    prog.getRange(2, 1, 2, HEADERS.Program.length).setValues([
      [p1, 'Mentoring Pekanan', 'Mentoring Rutin', '2026-09-20', '', '16.00 - 17.30', 'Masjid Al-Istiqomah',
       'Razan', 'Berjalan', 'Menjaga rutinitas halaqah pekanan dan mempererat ukhuwah antaranggota.', '', new Date()],
      [p2, 'Kajian Akbar + Makan Bersama', 'Nongkrong', '2026-10-11', '', '08.00 - 11.30', 'Aula RW 04',
       'Razan', 'Rencana', 'Menghadirkan pemateri luar dan membuka kajian untuk teman di luar mentoring.', '', new Date()]
    ]);

    const rd = ss.getSheetByName(SHEETS.rundown);
    rd.getRange(2, 1, 4, HEADERS.Rundown.length).setValues([
      ['RD-1', p1, '16.00', '16.10', 'Pembukaan dan tilawah', 'Fajar', ''],
      ['RD-2', p1, '16.10', '16.40', 'Setoran hafalan', 'Razan', 'Tiap anggota satu halaman'],
      ['RD-3', p1, '16.40', '17.15', 'Materi pekanan', 'Pemateri', ''],
      ['RD-4', p1, '17.15', '17.30', 'Sharing dan doa penutup', 'Fajar', '']
    ]);

    const ps = ss.getSheetByName(SHEETS.persiapan);
    ps.getRange(2, 1, 3, HEADERS.Persiapan.length).setValues([
      ['CK-1', p2, 'Konfirmasi pemateri', 'Razan', '2026-09-25', 'Belum'],
      ['CK-2', p2, 'Pinjam aula dan sound system', 'Fajar', '2026-09-28', 'Belum'],
      ['CK-3', p2, 'Buat poster dan sebar undangan', 'Razan', '2026-10-01', 'Belum']
    ]);

    ss.getSheetByName(SHEETS.anggota).getRange(2, 1, 2, HEADERS.Anggota.length).setValues([
      ['Razan', 'Ketua', '', 'Ya', 1, ''],
      ['Fajar', 'Anggota', '', 'Ya', 2, '']
    ]);
  }

  const pf = ss.getSheetByName(SHEETS.profil);
  if (pf.getLastRow() < 2) {
    pf.getRange(2, 1, 6, 5).setValues([
      [_newId('PF'), 'Identitas', 'Logo', '', 0],
      [_newId('PF'), 'Identitas', 'Nama Kelompok', 'Mentoring Ashabul Istiqomah', 1],
      [_newId('PF'), 'Identitas', 'Periode', '2026 / 2027', 2],
      [_newId('PF'), 'Identitas', 'Deskripsi', 'Kelompok mentoring yang fokus menjaga rutinitas ibadah dan mempererat ukhuwah antaranggota.', 3],
      [_newId('PF'), 'Identitas', 'Jadwal Rutin', 'Setiap Sabtu, 16.00 sampai 17.30', 4],
      [_newId('PF'), 'Identitas', 'Tempat', 'Masjid Al-Istiqomah', 5]
    ]);
    pf.setColumnWidth(4, 420);
  }

  const ct = ss.getSheetByName(SHEETS.catatan);
  ct.getRange('B2:B').setNumberFormat('@');
  ct.setColumnWidth(4, 420);

  const kg = ss.getSheetByName(SHEETS.keuangan);
  kg.getRange('B2:B').setNumberFormat('@');
  kg.getRange('C2:C').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(KAS_LIST, true).build());
  kg.getRange('D2:D').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(JENIS_LIST, true).build());
  kg.getRange('F2:F').setNumberFormat('#,##0');

  _hapusCache();
  return 'Setup selesai. Lanjut deploy web app.';
}

/**
 * Ngerapihin struktur sheet ke bentuk sekarang:
 * - Profil: ID, Bagian, Judul, Isi, Urutan
 * - Catatan: ID, Tanggal, Judul, Isi, Pencatat
 * Sheet Konten lama digabung ke Profil, dan baris Catatan Pertemuan yang
 * sempat nyampur di Profil dikembalikan ke sheet Catatan. Aman diulang.
 */
function _migrasiProfil(ss) {
  const pf = ss.getSheetByName(SHEETS.profil);
  if (!pf) return;

  const kt = ss.getSheetByName('Konten');
  const kolom = Math.max(pf.getLastColumn(), 1);
  const head = pf.getRange(1, 1, 1, kolom).getValues()[0].map(function (h) { return String(h).trim(); });
  const bentukLama = head[0] === 'Kunci';
  const bentukGabung = head[5] === 'Tanggal' && head[6] === 'Pencatat';
  if (!bentukLama && !bentukGabung && !kt) return;

  const barisProfil = [];
  const barisCatatan = [];

  if (pf.getLastRow() > 1) {
    const lebar = bentukLama ? 3 : (bentukGabung ? 7 : 5);
    pf.getRange(2, 1, pf.getLastRow() - 1, lebar).getValues().forEach(function (r) {
      if (bentukLama) {
        if (String(r[0]).trim()) barisProfil.push(['', 'Identitas', String(r[0]).trim(), String(r[1] || '')]);
        return;
      }
      if (!String(r[2]).trim()) return;
      const bagian = String(r[1] || 'Lainnya');
      if (bagian.toLowerCase().replace(/[^a-z]/g, '') === 'catatanpertemuan') {
        barisCatatan.push([String(r[0] || ''), _cell(r[5]), String(r[2]), String(r[3] || ''), String(r[6] || '')]);
      } else {
        barisProfil.push([String(r[0] || ''), bagian, String(r[2]), String(r[3] || '')]);
      }
    });
  }

  if (kt && kt.getLastRow() > 1) {
    kt.getRange(2, 1, kt.getLastRow() - 1, 5).getValues().forEach(function (r) {
      if (String(r[2]).trim()) barisProfil.push([String(r[0] || ''), String(r[1] || 'Lainnya'), String(r[2]), String(r[3] || '')]);
    });
  }

  pf.clear();
  pf.getRange(1, 1, 1, 5).setValues([HEADERS.Profil]);
  if (barisProfil.length) {
    pf.getRange(2, 1, barisProfil.length, 5).setValues(barisProfil.map(function (r, i) {
      return [r[0] || _newId('PF'), r[1], r[2], r[3], i + 1];
    }));
  }

  if (barisCatatan.length) {
    let ct = ss.getSheetByName(SHEETS.catatan);
    if (!ct) ct = ss.insertSheet(SHEETS.catatan);
    if (ct.getLastRow() < 1) ct.getRange(1, 1, 1, 5).setValues([HEADERS.Catatan]);
    const adaId = ct.getLastRow() > 1
      ? ct.getRange(2, 1, ct.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); })
      : [];
    const baru = barisCatatan.filter(function (r) { return adaId.indexOf(r[0]) === -1; });
    if (baru.length) {
      ct.getRange(ct.getLastRow() + 1, 1, baru.length, 5).setValues(baru.map(function (r) {
        return [r[0] || _newId('CT'), r[1], r[2], r[3], r[4]];
      }));
      ct.getRange(2, 2, ct.getLastRow() - 1, 1).setNumberFormat('@');
    }
  }

  if (kt) ss.deleteSheet(kt);
}

/**
 * Ngisi Profil, Konten, dan Program kerja dari hasil rapat evaluasi mentoring.
 * Aman dijalankan berkali-kali: baris yang judulnya udah ada bakal dilewati.
 * Jalanin sekali dari editor Apps Script, sama kayak setupSpreadsheet().
 */
function isiDataRapat() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  setupSpreadsheet();
  const catatan = [];

  /* ---- Profil: identitas, pengertian, metode, organisasi ---- */
  const pf = ss.getSheetByName(SHEETS.profil);
  const isiProfil = [
    ['Identitas', 'Motto',
      'Berproses, bertumbuh dan berkembang bersama keluarga mentoring Ashabul Istiqomah. Dari ane untuk mentoring yang hebat dan berdampak.'],
    ['Pengertian', 'Apa itu mentoring',
      'Mentoring adalah proses bimbingan, pendidikan, pengetahuan, dan penanaman nilai karakter dari seorang mentor melalui dinamika bersama anggota, untuk mendukung pengembangan pribadi, sosial, belajar karier, dan agama.'],
    ['Pengertian', 'Bentuk layanan',
      'Ada dua bentuk layanan. Pertama liqo atau pertemuan kelompok bersama. Kedua konseling dan konsultasi individu, menyesuaikan kebutuhan masing-masing anggota.'],
    ['Metode', 'Jadwal pertemuan',
      'Mulai Oktober 2026 pertemuan diadakan di momen tertentu: libur, tanggal merah, masa semesteran, atau akhir tahun.\n\nRiwayat sebelumnya: sepekan sekali dan dua pekan sekali saat masa sekolah di SMKN 22, lalu sebulan sekali dan dua sampai tiga bulan sekali setelah lulus.\n\nFrekuensi finalnya masih perlu diskusi lanjut.'],
    ['Organisasi', 'Struktur pengurus',
      'Divisi-divisi mentoring dibubarkan dan diganti pengurus inti yang terdiri dari Ketua, Sekretaris, dan Bendahara.'],
    ['Organisasi', 'Kas mentoring',
      'Ada dua kas: Kas Mentoring dan Kas Yatim. Rekap saldo per September 2026 dipegang Husein dan Latif.'],
    ['Organisasi', 'Kendala yang dibahas',
      'Delapan kendala hasil evaluasi: kurang kompak dan solid, sulit mengatur waktu, sulit mengatur tempat, sikap mengabaikan dan menyepelekan, belum punya tujuan yang jelas, drama hubungan, drama perkuliahan, dan drama pekerjaan.\n\nSolusi tiap poin masih perlu diskusi lanjut.'],
    ['Organisasi', 'Tindak lanjut',
      '1. Berdoa bersama meminta kekuatan istiqomah dan petunjuk dari Allah SWT dan Rasulullah SAW.\n2. Berjanji dan berkomitmen bersama anggota mentoring.\n3. Saling meminta maaf dan menjaga komunikasi untuk berproses, bertumbuh, dan berkembang bersama di Mentoring Ashabul Istiqomah.']
  ];
  const judulAda = pf.getLastRow() > 1
    ? pf.getRange(2, 3, pf.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); })
    : [];
  isiProfil.forEach(function (r) {
    if (judulAda.indexOf(r[1].toLowerCase()) === -1) {
      const baris = pf.getLastRow() + 1;
      pf.getRange(baris, 1, 1, 5).setValues([[_newId('PF'), r[0], r[1], r[2], baris - 1]]);
      catatan.push('Profil: ' + r[1]);
    }
  });

  /* ---- Program kerja ---- */
  const prog = ss.getSheetByName(SHEETS.program);
  const ps = ss.getSheetByName(SHEETS.persiapan);
  const isiProgram = [
    {
      nama: 'Santunan dan Open Donasi Yatim Dhuafa',
      kategori: 'Sosial',
      tujuan: 'Menyalurkan santunan dan donasi dari anggota mentoring untuk yatim dan dhuafa.',
      catatan: 'Waktu pelaksanaan: momen Lebaran yatim dan bulan Ramadhan. Teknis, target dana, dan penerima masih perlu diskusi lanjut.',
      persiapan: ['Tentukan target dana dan calon penerima', 'Buka open donasi ke anggota', 'Rekap donasi masuk', 'Salurkan santunan dan dokumentasikan']
    },
    {
      nama: 'Kegiatan Ramadhan',
      kategori: 'Keagamaan',
      tujuan: 'Mengisi bulan Ramadhan dengan rangkaian kegiatan bersama anggota mentoring.',
      catatan: 'Waktu: bulan Ramadhan. Rincian tiap kegiatan masih perlu diskusi lanjut.',
      persiapan: ['Buka bersama', 'ODOZ, one day one juz', 'Bagi takjil', 'Sedekah', 'Silaturahmi Idul Fitri']
    },
    {
      nama: 'PHBI, Peringatan Hari Besar Islam',
      kategori: 'Keagamaan',
      tujuan: 'Memperingati hari besar Islam bersama anggota sepanjang tahun.',
      catatan: 'Waktu menyesuaikan kalender Hijriah. Teknis tiap agenda masih perlu diskusi lanjut.',
      persiapan: ['Buka bersama puasa sunnah Idul Adha dan bakar-bakar', 'Nuzulul Quran atau Lailatul Qadar', 'Isra Miraj', 'Maulid Nabi', 'Muharram', 'Rouha dan ziarah menjelang Ramadhan']
    }
  ];
  const namaAda = prog.getLastRow() > 1
    ? prog.getRange(2, 2, prog.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); })
    : [];

  isiProgram.forEach(function (p) {
    if (namaAda.indexOf(p.nama.toLowerCase()) > -1) return;
    const id = _newId('PRG');
    prog.getRange(prog.getLastRow() + 1, 1, 1, HEADERS.Program.length).setValues([[
      id, p.nama, p.kategori, '', '', '', '', '', 'Rencana', p.tujuan, p.catatan,
      Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm')
    ]]);
    p.persiapan.forEach(function (item) {
      ps.getRange(ps.getLastRow() + 1, 1, 1, HEADERS.Persiapan.length)
        .setValues([[_newId('CK'), id, item, '', '', 'Belum']]);
    });
    catatan.push('Program: ' + p.nama);
  });

  /* ---- Tambahan buat Milad yang udah ada ---- */
  const idMilad = _cariMilad(prog);
  if (idMilad) {
    const sudah = ps.getLastRow() > 1
      ? ps.getRange(2, 3, ps.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim().toLowerCase(); })
      : [];
    ['Tentukan tempat final: vila, camping, atau piknik ke Telaga Saat',
     'Susun anggaran biaya',
     'Siapkan hadiah untuk tukar kado',
     'Konfirmasi kehadiran anggota',
     'Siapkan perlengkapan acara'].forEach(function (item) {
      if (sudah.indexOf(item.toLowerCase()) === -1) {
        ps.getRange(ps.getLastRow() + 1, 1, 1, HEADERS.Persiapan.length)
          .setValues([[_newId('CK'), idMilad, item, '', '', 'Belum']]);
        catatan.push('Persiapan milad: ' + item);
      }
    });

    const rd = ss.getSheetByName(SHEETS.rundown);
    const adaRundown = rd.getLastRow() > 1 &&
      rd.getRange(2, 2, rd.getLastRow() - 1, 1).getValues()
        .some(function (r) { return String(r[0]).trim() === idMilad; });
    if (!adaRundown) {
      ['Liqo dan sharing', 'Games', 'Makan bersama', 'Tukar hadiah'].forEach(function (keg) {
        rd.getRange(rd.getLastRow() + 1, 1, 1, HEADERS.Rundown.length)
          .setValues([[_newId('RD'), idMilad, '', '', keg, '', '']]);
      });
      catatan.push('Rundown milad: 4 acara, jamnya diisi sendiri');
    }
  }

  _hapusCache();
  return catatan.length ? 'Ditambahkan:\n' + catatan.join('\n') : 'Semua data sudah ada, nggak ada yang ditambah.';
}

function _cariMilad(prog) {
  if (prog.getLastRow() < 2) return '';
  const rows = prog.getRange(2, 1, prog.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).toLowerCase().indexOf('milad') > -1) return String(rows[i][0]);
  }
  return '';
}

/* ============================ HELPERS ============================ */
function _sheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet && HEADERS[name]) {
    // sheet baru (misal Form/Jawaban) dibuat sendiri, nggak perlu jalanin setup lagi
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]])
      .setFontWeight('bold').setBackground('#1E6F5C').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  if (!sheet) throw new Error('Sheet "' + name + '" belum ada. Jalankan setupSpreadsheet() dulu.');
  return sheet;
}

function _tz() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Jakarta';
}

function _cell(value) {
  if (value instanceof Date) return Utilities.formatDate(value, _tz(), 'yyyy-MM-dd');
  return value === null || value === undefined ? '' : String(value).trim();
}

function _read(name) {
  const sheet = _sheet(name);
  if (sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const head = values.shift().map(function (h) { return String(h).trim(); });
  return values
    .map(function (row, i) {
      const obj = { _row: i + 2 };
      head.forEach(function (h, c) { if (h) obj[h] = _cell(row[c]); });
      return obj;
    })
    .filter(function (obj) { return head.some(function (h) { return h && obj[h] !== ''; }); });
}

function _findRow(name, id) {
  const sheet = _sheet(name);
  const ids = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).getValues();
  for (let i = 1; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(id).trim()) return i + 1;
  }
  return -1;
}

function _newId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10);
}

/* ---- kode pengurus + batas percobaan ---- */
const BATAS_SALAH = 8;          // salah sebanyak ini...
const JEDA_KUNCI_DETIK = 600;   // ...mode pengurus dikunci 10 menit

function _kodeAsli() {
  const k = PropertiesService.getScriptProperties().getProperty('KODE_PENGURUS');
  if (!k || !String(k).trim()) {
    throw new Error('Kode pengurus belum diatur di Script Properties Apps Script.');
  }
  return String(k).trim();
}

function _cocok(kode) {
  const cache = CacheService.getScriptCache();
  if (cache.get('kunci_pengurus')) {
    throw new Error('Terlalu banyak percobaan kode salah. Coba lagi 10 menit lagi.');
  }
  if (String(kode || '').trim() === _kodeAsli()) return true;

  const salah = Number(cache.get('salah_pengurus') || 0) + 1;
  if (salah >= BATAS_SALAH) {
    cache.put('kunci_pengurus', '1', JEDA_KUNCI_DETIK);
    cache.remove('salah_pengurus');
  } else {
    cache.put('salah_pengurus', String(salah), JEDA_KUNCI_DETIK);
  }
  return false;
}

function _guard(kode) {
  if (!_cocok(kode)) throw new Error('Kode pengurus salah. Data tidak diubah.');
}

/* ============================ READ ============================ */

/* ---- cache data biar baca cepat ---- */
const CACHE_DETIK = 300;      // data dianggap segar 5 menit
const CACHE_POTONG = 90000;   // batas aman ukuran per kunci cache

function _hapusCache() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('data_n') || 0);
  const kunci = ['data_n'];
  for (let i = 0; i < n; i++) kunci.push('data_' + i);
  cache.removeAll(kunci);
}

function _simpanCache(obj) {
  try {
    const teks = JSON.stringify(obj);
    const isi = {};
    let n = 0;
    for (let i = 0; i < teks.length; i += CACHE_POTONG) isi['data_' + (n++)] = teks.slice(i, i + CACHE_POTONG);
    isi.data_n = String(n);
    CacheService.getScriptCache().putAll(isi, CACHE_DETIK);
  } catch (e) { /* cache cuma bonus, gagal nggak masalah */ }
}

function _ambilCache() {
  try {
    const cache = CacheService.getScriptCache();
    const n = Number(cache.get('data_n') || 0);
    if (!n) return null;
    const kunci = [];
    for (let i = 0; i < n; i++) kunci.push('data_' + i);
    const semua = cache.getAll(kunci);
    let teks = '';
    for (let i = 0; i < n; i++) {
      if (semua['data_' + i] == null) return null;
      teks += semua['data_' + i];
    }
    return JSON.parse(teks);
  } catch (e) { return null; }
}

function getData() {
  const cached = _ambilCache();
  if (cached) return cached;
  const data = _bacaSemua();
  _simpanCache(data);
  return data;
}

function _bacaSemua() {
  _autoSelesai();
  return {
    program: _read(SHEETS.program).sort(function (a, b) {
      return String(a['Tanggal Mulai'] || '9999').localeCompare(String(b['Tanggal Mulai'] || '9999'));
    }),
    rundown: _read(SHEETS.rundown).sort(function (a, b) {
      return String(a.Mulai || '').localeCompare(String(b.Mulai || ''));
    }),
    persiapan: _read(SHEETS.persiapan),
    anggota: _read(SHEETS.anggota).sort(function (a, b) {
      const ua = Number(a.Urutan) || 999, ub = Number(b.Urutan) || 999;
      return ua === ub ? String(a.Nama).localeCompare(String(b.Nama)) : ua - ub;
    }),
    profil: _read(SHEETS.profil).sort(function (a, b) {
      return (Number(a.Urutan) || 999) - (Number(b.Urutan) || 999);
    }),
    catatan: _read(SHEETS.catatan).sort(function (a, b) {
      return String(b.Tanggal || '').localeCompare(String(a.Tanggal || ''));
    }),
    dokumentasi: _read(SHEETS.dokumentasi).sort(function (a, b) {
      return String(b.Tanggal || '').localeCompare(String(a.Tanggal || ''));
    }),
    keuangan: _read(SHEETS.keuangan).sort(function (a, b) {
      return String(b.Tanggal || '').localeCompare(String(a.Tanggal || ''));
    }),
    form: _read(SHEETS.form).map(function (f) {
      let soal = [];
      try { soal = JSON.parse(f.Pertanyaan || '[]'); } catch (e) { soal = []; }
      return { ID: f.ID, Judul: f.Judul, Deskripsi: f.Deskripsi, Pertanyaan: soal,
        Status: f.Status || 'Buka', Tenggat: f.Tenggat, Dibuat: f.Dibuat, Wajib: f.Wajib || 'Ya' };
    }).sort(function (a, b) { return String(b.Dibuat || '').localeCompare(String(a.Dibuat || '')); }),
    jawaban: _read(SHEETS.jawaban).map(function (j) {
      let isi = {};
      try { isi = JSON.parse(j.Isi || '{}'); } catch (e) { isi = {}; }
      return { ID: j.ID, 'ID Form': j['ID Form'], Waktu: j.Waktu, Isi: isi };
    }),
    kehadiran: _read(SHEETS.hadir).map(function (h) {
      return { 'ID Program': h['ID Program'], Nama: h.Nama, RSVP: h.RSVP, Hadir: h.Hadir, Waktu: h.Waktu, Cara: h.Cara };
    }),
    usulan: _read(SHEETS.usulan).sort(function (a, b) {
      return String(b.Waktu || '').localeCompare(String(a.Waktu || ''));
    }),
    opsi: { status: STATUS_LIST, kategori: KATEGORI_LIST, kas: KAS_LIST, jenis: JENIS_LIST, bagian: BAGIAN_LIST }
  };
}

/**
 * Program yang tanggal terakhirnya udah lewat (minimal kemarin) otomatis jadi Selesai.
 * Status Batal dan Selesai nggak disentuh.
 */
function _autoSelesai() {
  const lock = LockService.getScriptLock();
  const sudahPegang = lock.hasLock();
  if (!sudahPegang && !lock.tryLock(5000)) return;
  try {
    const sheet = _sheet(SHEETS.program);
    const n = sheet.getLastRow() - 1;
    if (n < 1) return;

    const hariIni = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd');
    const stempel = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm');
    const nilai = sheet.getRange(2, 1, n, HEADERS.Program.length).getValues();
    const status = nilai.map(function (r) { return [r[8]]; });
    const update = nilai.map(function (r) { return [r[11]]; });
    let berubah = false;

    nilai.forEach(function (r, i) {
      const s = String(r[8]).trim();
      if (s === 'Selesai' || s === 'Batal') return;
      const akhir = _cell(r[4]) || _cell(r[3]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(akhir)) return;
      if (akhir < hariIni) {
        status[i][0] = 'Selesai';
        update[i][0] = stempel;
        berubah = true;
      }
    });

    if (berubah) {
      sheet.getRange(2, 9, n, 1).setValues(status);
      sheet.getRange(2, 12, n, 1).setValues(update);
    }
  } finally {
    if (!sudahPegang) lock.releaseLock();
  }
}

function cekKode(kode) {
  return _cocok(kode);
}

/* ============================ WRITE: PROGRAM ============================ */

function simpanProgram(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.program);
    const baris = [
      data.id || _newId('PRG'),
      data.nama || '',
      data.kategori || '',
      data.tanggalMulai || '',
      data.tanggalSelesai || '',
      data.waktu || '',
      data.lokasi || '',
      data.pj || '',
      data.status || 'Rencana',
      data.tujuan || '',
      data.catatan || '',
      Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm')
    ];
    let row = data.id ? _findRow(SHEETS.program, data.id) : -1;
    const lama = row > 0 ? sheet.getRange(row, 1, 1, baris.length).getValues()[0].map(_cell) : null;
    if (row < 0) row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
    sheet.getRange(row, 4, 1, 3).setNumberFormat('@');
    _notifProgram(baris, lama);
    if (data.dariUsulan) _tandaiUsulan(data.dariUsulan, 'Diterima', baris[0]);
    return getData();
  } finally {
    lock.releaseLock();
  }
}

function ubahStatus(id, status, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.program, id);
  if (row < 0) throw new Error('Program tidak ditemukan.');
  const sheet = _sheet(SHEETS.program);
  const lama = sheet.getRange(row, 1, 1, HEADERS.Program.length).getValues()[0].map(_cell);
  sheet.getRange(row, 9).setValue(status);
  const baru = lama.slice(); baru[8] = status;
  _notifProgram(baru, lama);
  sheet.getRange(row, 12).setValue(Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm'));
  return getData();
}

function hapusProgram(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.program, id);
  if (row > 0) _sheet(SHEETS.program).deleteRow(row);
  _hapusAnak(SHEETS.rundown, id);
  _hapusAnak(SHEETS.persiapan, id);
  if (SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.hadir)) _hapusAnak(SHEETS.hadir, id);
  return getData();
}

function _hapusAnak(sheetName, idProgram) {
  const sheet = _sheet(sheetName);
  if (sheet.getLastRow() < 2) return;
  const values = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0]).trim() === String(idProgram).trim()) sheet.deleteRow(i + 2);
  }
}

/* ============================ WRITE: RUNDOWN ============================ */

function simpanRundown(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const sheet = _sheet(SHEETS.rundown);
  const baris = [
    data.id || _newId('RD'),
    data.idProgram,
    data.mulai || '',
    data.selesai || '',
    data.kegiatan || '',
    data.pic || '',
    data.keterangan || ''
  ];
  let row = data.id ? _findRow(SHEETS.rundown, data.id) : -1;
  if (row < 0) row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 3, 1, 2).setNumberFormat('@');
  return getData();
}

function hapusRundown(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.rundown, id);
  if (row > 0) _sheet(SHEETS.rundown).deleteRow(row);
  return getData();
}

/* ============================ WRITE: PERSIAPAN ============================ */

// Daftar persiapan terbuka buat semua anggota: nambah, edit, centang, dan hapus
// nggak butuh kode pengurus. Program, rundown, dan anggota tetap dikunci.
function simpanPersiapan(payload) {
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const sheet = _sheet(SHEETS.persiapan);
  const baris = [
    data.id || _newId('CK'),
    data.idProgram,
    data.item || '',
    data.pic || '',
    data.deadline || '',
    data.selesai ? 'Selesai' : 'Belum'
  ];
  let row = data.id ? _findRow(SHEETS.persiapan, data.id) : -1;
  if (row < 0) row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 5).setNumberFormat('@');
  return getData();
}

// Centang persiapan sengaja tidak butuh kode pengurus, biar anggota ikut update.
// Nambah, edit, dan hapus item tetap cuma bisa lewat mode pengurus.
function togglePersiapan(id, selesai) {
  const row = _findRow(SHEETS.persiapan, id);
  if (row > 0) _sheet(SHEETS.persiapan).getRange(row, 6).setValue(selesai ? 'Selesai' : 'Belum');
  return getData();
}

function hapusPersiapan(id) {
  const row = _findRow(SHEETS.persiapan, id);
  if (row > 0) _sheet(SHEETS.persiapan).deleteRow(row);
  return getData();
}

/* ============================ WRITE: ANGGOTA ============================ */

function simpanAnggota(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const nama = String(data.nama || '').trim();
  if (!nama) throw new Error('Nama anggota belum diisi.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.anggota);
    const baris = [
      nama,
      data.peran || 'Anggota',
      data.kontak || '',
      data.aktif === false ? 'Tidak' : 'Ya',
      data.urutan === '' || data.urutan === undefined ? '' : Number(data.urutan),
      _fotoAman(data.foto)
    ];
    let row = Number(data.row || 0);
    if (!row || row < 2 || row > sheet.getLastRow()) row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
    return getData();
  } finally {
    lock.releaseLock();
  }
}

function hapusAnggota(row, kode) {
  _guard(kode);
  const sheet = _sheet(SHEETS.anggota);
  const r = Number(row);
  if (r >= 2 && r <= sheet.getLastRow()) sheet.deleteRow(r);
  return getData();
}

/* ============================ WRITE: PROFIL ============================ */

function simpanProfil(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!String(data.judul || '').trim()) throw new Error('Judul belum diisi.');
  const sheet = _sheet(SHEETS.profil);
  const baris = [
    data.id || _newId('PF'),
    data.bagian || 'Lainnya',
    String(data.judul).trim(),
    String(data.isi || ''),
    data.urutan === '' || data.urutan === undefined ? '' : Number(data.urutan)
  ];
  let row = data.id ? _findRow(SHEETS.profil, data.id) : -1;
  if (row < 0) row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  return getData();
}

function hapusProfil(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.profil, id);
  if (row > 0) _sheet(SHEETS.profil).deleteRow(row);
  return getData();
}

/* ============================ WRITE: CATATAN PERTEMUAN ============================ */

function simpanCatatan(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!String(data.judul || '').trim()) throw new Error('Judul pertemuan belum diisi.');
  const sheet = _sheet(SHEETS.catatan);
  // sheet lama belum punya kolom ID Program: tambahin judul kolomnya sekali
  if (String(sheet.getRange(1, 6).getValue()).trim() !== 'ID Program') sheet.getRange(1, 6).setValues([['ID Program']]);
  const baris = [
    data.id || _newId('CT'),
    data.tanggal || Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd'),
    String(data.judul).trim(),
    String(data.isi || ''),
    String(data.pencatat || '').trim(),
    String(data.idProgram || '').trim()
  ];
  let row = data.id ? _findRow(SHEETS.catatan, data.id) : -1;
  if (row < 0) {
    row = sheet.getLastRow() + 1;
    _antriNotif('info', '🗒️ Catatan pertemuan baru', baris[2] + (baris[4] ? ' · dicatat ' + baris[4] : ''), './#catatan', 'catatan');
  }
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 2).setNumberFormat('@');
  return getData();
}

function hapusCatatan(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.catatan, id);
  if (row > 0) _sheet(SHEETS.catatan).deleteRow(row);
  return getData();
}

/* ============================ FORM ============================ */

function simpanForm(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const judul = String(data.judul || '').trim();
  if (!judul) throw new Error('Judul form belum diisi.');
  const soal = (Array.isArray(data.pertanyaan) ? data.pertanyaan : []).slice(0, 50).map(function (q, i) {
    const tipe = TIPE_SOAL.indexOf(q.tipe) > -1 ? q.tipe : 'singkat';
    const opsi = (tipe === 'pilihan' || tipe === 'centang')
      ? (Array.isArray(q.opsi) ? q.opsi : []).map(function (o) { return String(o).trim().slice(0, 200); })
          .filter(Boolean).slice(0, 30)
      : [];
    return { id: String(q.id || ('q' + (i + 1))).slice(0, 20), label: String(q.label || '').trim().slice(0, 300),
      tipe: tipe, opsi: opsi, wajib: !!q.wajib };
  }).filter(function (q) { return q.label && ((q.tipe !== 'pilihan' && q.tipe !== 'centang') || q.opsi.length); });
  if (!soal.length) throw new Error('Tambahkan minimal satu pertanyaan.');

  const sheet = _sheet(SHEETS.form);
  let row = data.id ? _findRow(SHEETS.form, data.id) : -1;
  const dibuat = row > 0 ? sheet.getRange(row, 7).getValue()
    : Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm');
  const baris = [
    data.id || _newId('FM'), judul, String(data.deskripsi || '').slice(0, 2000), JSON.stringify(soal),
    data.status === 'Tutup' ? 'Tutup' : 'Buka', String(data.tenggat || ''), dibuat
  ];
  const lamaStatus = row > 0 ? String(sheet.getRange(row, 5).getValue()).trim() : '';
  // Wajib: Ya = diingetin ke semua anggota; Tidak = opsional (misal usulan kegiatan)
  if (String(sheet.getRange(1, 8).getValue()).trim() !== 'Wajib') sheet.getRange(1, 8).setValues([['Wajib']]);
  const lamaWajib = row > 0 ? String(sheet.getRange(row, 8).getValue()).trim() : '';
  const wajib = data.wajibIsi === undefined || data.wajibIsi === null ? (lamaWajib || 'Ya') : (data.wajibIsi === false || data.wajibIsi === 'Tidak' ? 'Tidak' : 'Ya');
  baris.push(wajib);
  if (row < 0) row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 6, 1, 2).setNumberFormat('@');
  if (baris[4] === 'Buka' && lamaStatus !== 'Buka') {
    _antriNotif('form', '📝 Form baru: ' + judul,
      wajib === 'Tidak' ? 'Opsional, isi kalau ada yang mau disampaikan.'
        : (baris[5] ? 'Wajib diisi sebelum ' + _tglIndo(baris[5]) + '. ' : 'Wajib diisi semua anggota. ') + 'Yuk isi sekarang, cuma sebentar.',
      './#form=' + baris[0], 'form-' + baris[0]);
  }
  return getData();
}

function hapusForm(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.form, id);
  if (row > 0) _sheet(SHEETS.form).deleteRow(row);
  _hapusAnak(SHEETS.jawaban, id);
  return getData();
}

// Terbuka buat siapa aja: anggota ngisi form tanpa kode pengurus.
function kirimJawaban(payload) {
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const form = _read(SHEETS.form).filter(function (f) { return f.ID === data.idForm; })[0];
  if (!form) throw new Error('Form tidak ditemukan.');
  if (form.Status === 'Tutup') throw new Error('Form ini sudah ditutup.');
  const hariIni = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd');
  if (form.Tenggat && form.Tenggat < hariIni) throw new Error('Batas waktu pengisian form ini sudah lewat.');

  let soal = [];
  try { soal = JSON.parse(form.Pertanyaan || '[]'); } catch (e) { soal = []; }
  const masuk = data.isi || {};
  const isi = {};
  soal.forEach(function (q) {
    let v = masuk[q.id];
    if (q.tipe === 'centang') {
      v = (Array.isArray(v) ? v : []).map(String).filter(function (o) { return q.opsi.indexOf(o) > -1; });
      if (q.wajib && !v.length) throw new Error('Pertanyaan "' + q.label + '" wajib diisi.');
    } else {
      v = String(v == null ? '' : v).trim().slice(0, q.tipe === 'paragraf' ? 3000 : 300);
      if (q.tipe === 'pilihan' && v && q.opsi.indexOf(v) === -1) v = '';
      if (q.tipe === 'tanggal' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) v = '';
      if (q.wajib && !v) throw new Error('Pertanyaan "' + q.label + '" wajib diisi.');
    }
    isi[q.id] = v;
  });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.jawaban);
    const waktu = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm');
    sheet.appendRow([_newId('JW'), form.ID, waktu, JSON.stringify(isi)]);
    sheet.getRange(sheet.getLastRow(), 3).setNumberFormat('@');
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/* ============================ WRITE: KEUANGAN ============================ */

function simpanKeuangan(payload, kode) {
  _guard(kode);
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!String(data.keterangan || '').trim()) throw new Error('Keterangan belum diisi.');
  const jumlah = Number(data.jumlah);
  if (!jumlah || jumlah <= 0) throw new Error('Jumlah harus lebih dari nol.');

  const sheet = _sheet(SHEETS.keuangan);
  const baris = [
    data.id || _newId('KU'),
    data.tanggal || Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd'),
    KAS_LIST.indexOf(data.kas) > -1 ? data.kas : KAS_LIST[0],
    JENIS_LIST.indexOf(data.jenis) > -1 ? data.jenis : JENIS_LIST[0],
    String(data.keterangan).trim(),
    jumlah
  ];
  let row = data.id ? _findRow(SHEETS.keuangan, data.id) : -1;
  if (row < 0) row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 2).setNumberFormat('@');
  return getData();
}

function hapusKeuangan(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.keuangan, id);
  if (row > 0) _sheet(SHEETS.keuangan).deleteRow(row);
  return getData();
}

/* ============================ WRITE: DOKUMENTASI ============================ */

// Nambah dokumentasi terbuka buat semua anggota.
function simpanDokumentasi(payload) {
  const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!String(data.judul || '').trim()) throw new Error('Judul dokumentasi belum diisi.');
  if (!/^https?:\/\//i.test(String(data.link || ''))) throw new Error('Link harus diawali http:// atau https://');
  const sheet = _sheet(SHEETS.dokumentasi);
  const baris = [
    data.id || _newId('DK'),
    data.idProgram || '',
    String(data.judul).trim(),
    String(data.link).trim(),
    data.tanggal || Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd')
  ];
  let row = data.id ? _findRow(SHEETS.dokumentasi, data.id) : -1;
  if (row < 0) {
    row = sheet.getLastRow() + 1;
    _antriNotif('info', '📸 Dokumentasi baru', baris[2], './#dokumentasi', 'dokumentasi');
  }
  sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  sheet.getRange(row, 5).setNumberFormat('@');
  return getData();
}

// Hapus dokumentasi tetap dikunci supaya arsip nggak hilang nggak sengaja.
function hapusDokumentasi(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.dokumentasi, id);
  if (row > 0) {
    const sheet = _sheet(SHEETS.dokumentasi);
    const file = sheet.getLastColumn() >= 7 ? String(sheet.getRange(row, 7).getValue()).trim() : '';
    sheet.deleteRow(row);
    // file hasil upload dari aplikasi ikut dibuang ke Sampah Drive (masih bisa dipulihkan 30 hari)
    if (file) { try { DriveApp.getFileById(file).setTrashed(true); } catch (e) {} }
  }
  return getData();
}

/* ============================ UPLOAD FOTO & VIDEO ============================ */
/*
 * Foto/video dari aplikasi masuk ke folder Google Drive dokumentasi, satu subfolder per program.
 * Setup: Script Properties > FOLDER_DOKUMENTASI = ID folder induk
 * (bagian setelah /folders/ di link folder). Akun yang deploy harus jadi Editor folder itu.
 * File dikirim dipotong-potong (3 MB) lewat upload "resumable" Google Drive,
 * jadi video besar tetap bisa walau batas kiriman Apps Script kecil.
 */

const BATAS_UNGGAH_MB = 300;
const POTONG_UNGGAH = 3 * 1024 * 1024; // kelipatan 256 KB, syarat upload resumable

function _folderInduk() {
  const id = String(_prop().getProperty('FOLDER_DOKUMENTASI') || '').trim();
  if (!id) throw new Error('Folder dokumentasi belum diatur (Script Properties FOLDER_DOKUMENTASI).');
  return DriveApp.getFolderById(id);
}

function _folderProgram(idProgram) {
  const p = _prop();
  let peta = {};
  try { peta = JSON.parse(p.getProperty('FOLDER_PROGRAM') || '{}'); } catch (e) { peta = {}; }
  const kunci = idProgram || '_umum';
  if (peta[kunci]) {
    try {
      const f = DriveApp.getFolderById(peta[kunci]);
      if (!f.isTrashed()) return f;
    } catch (e) {}
  }
  const induk = _folderInduk();
  let nama = 'Lain-lain';
  if (idProgram) {
    const prog = _read(SHEETS.program).filter(function (x) { return x.ID === idProgram; })[0];
    if (!prog) throw new Error('Program tidak ditemukan.');
    const tgl = prog['Tanggal Mulai'];
    nama = String(prog['Nama Program'] || 'Program').replace(/[\\/:*?"<>|]+/g, ' ').trim() +
      (/^\d{4}-\d{2}/.test(tgl) ? ' (' + _tglIndo(tgl).replace(/^\d+ /, '') + ')' : '');
  }
  const ada = induk.getFoldersByName(nama);
  const f = ada.hasNext() ? ada.next() : induk.createFolder(nama);
  peta[kunci] = f.getId();
  p.setProperty('FOLDER_PROGRAM', JSON.stringify(peta));
  return f;
}

function mulaiUnggah(payload) {
  // dimatikan: upload lewat script di akun mentoring (Upload.gs) biar nggak makan kuota akun yang deploy dashboard.
  // Hidupkan lagi cuma kalau sengaja: Script Properties UNGGAH_LEWAT_API = ya
  if (String(_prop().getProperty('UNGGAH_LEWAT_API') || '') !== 'ya') throw new Error('Upload lewat dashboard dimatikan. Pakai script upload akun mentoring.');
  const d = typeof payload === 'string' ? JSON.parse(payload) : (payload || {});
  const mime = String(d.mime || '').toLowerCase();
  if (!/^(image|video)\//.test(mime)) throw new Error('Cuma bisa upload foto atau video.');
  const ukuran = Number(d.ukuran);
  if (!(ukuran > 0)) throw new Error('File kosong.');
  if (ukuran > BATAS_UNGGAH_MB * 1024 * 1024) throw new Error('File terlalu besar (maks ' + BATAS_UNGGAH_MB + ' MB). Kirim lewat link aja.');
  const folder = _folderProgram(String(d.idProgram || ''));
  const nama = String(d.nama || 'dokumentasi').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 120);
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime,
      'X-Upload-Content-Length': String(ukuran) },
    payload: JSON.stringify({ name: nama, parents: [folder.getId()], description: 'Upload dari dashboard Ashabul Istiqomah' })
  });
  const lok = res.getHeaders()['Location'] || res.getHeaders()['location'];
  if (res.getResponseCode() !== 200 || !lok) throw new Error('Gagal mulai upload ke Drive (' + res.getResponseCode() + ').');
  const sesi = Utilities.getUuid();
  CacheService.getScriptCache().put('unggah_' + sesi, JSON.stringify({
    url: lok, ukuran: ukuran, mime: mime, idProgram: String(d.idProgram || ''),
    judul: String(d.judul || nama).trim().slice(0, 150), tanggal: String(d.tanggal || '')
  }), 21600);
  return { sesi: sesi, potong: POTONG_UNGGAH };
}

function unggahPotong(sesi, mulai, b64) {
  const c = CacheService.getScriptCache();
  const raw = c.get('unggah_' + String(sesi || ''));
  if (!raw) throw new Error('Sesi upload habis, coba upload ulang.');
  const s = JSON.parse(raw);
  mulai = Number(mulai);
  const isi = Utilities.base64Decode(String(b64 || ''));
  if (!isi.length || isi.length > POTONG_UNGGAH || mulai < 0 || mulai + isi.length > s.ukuran) throw new Error('Potongan file tidak valid.');
  const akhir = mulai + isi.length - 1;
  const res = UrlFetchApp.fetch(s.url, {
    method: 'put', contentType: s.mime, payload: isi, muteHttpExceptions: true, followRedirects: false,
    headers: { 'Content-Range': 'bytes ' + mulai + '-' + akhir + '/' + s.ukuran }
  });
  const kode = res.getResponseCode();
  if (kode === 308) return { lanjut: true, diterima: akhir + 1 };
  if (kode !== 200 && kode !== 201) throw new Error('Upload ke Drive gagal (' + kode + ').');
  const fileId = JSON.parse(res.getContentText()).id;
  c.remove('unggah_' + sesi);

  // biar bisa dilihat di aplikasi tanpa login Google
  try { DriveApp.getFileById(fileId).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return _catatFile(fileId, s.mime, s.idProgram, s.judul, s.tanggal);
}

/**
 * Dipanggil dashboard setelah file selesai diupload lewat script upload di akun mentoring.
 * File dicek dulu: harus ada di dalam folder dokumentasi (folder induk atau subfoldernya).
 */
function catatUnggahan(payload) {
  const d = typeof payload === 'string' ? JSON.parse(payload) : (payload || {});
  const fileId = String(d.fileId || '').trim();
  if (!/^[\w-]{10,100}$/.test(fileId)) throw new Error('File tidak valid.');
  const induk = _folderInduk().getId();
  let file;
  try { file = DriveApp.getFileById(fileId); } catch (e) { throw new Error('File belum kebaca di Drive. Pastikan folder dokumentasi dibagikan ke akun dashboard.'); }
  let sah = false;
  const ortu = file.getParents();
  while (ortu.hasNext() && !sah) {
    const f = ortu.next();
    if (f.getId() === induk) sah = true;
    else { const kakek = f.getParents(); while (kakek.hasNext()) if (kakek.next().getId() === induk) sah = true; }
  }
  if (!sah) throw new Error('File bukan dari folder dokumentasi.');
  if (_read(SHEETS.dokumentasi).some(function (x) { return x.File === fileId; })) return getData();
  const mime = file.getMimeType();
  if (!/^(image|video)\//.test(mime)) throw new Error('Cuma bisa foto atau video.');
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return _catatFile(fileId, mime, String(d.idProgram || ''), String(d.judul || file.getName()).trim().slice(0, 150), String(d.tanggal || ''));
}

function _catatFile(fileId, mime, idProgram, judul, tanggal) {
  const s = { mime: mime, idProgram: idProgram, judul: judul, tanggal: tanggal };
  const sheet = _sheet(SHEETS.dokumentasi);
  if (String(sheet.getRange(1, 6).getValue()).trim() !== 'Jenis') sheet.getRange(1, 6, 1, 2).setValues([['Jenis', 'File']]);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const baris = [_newId('DK'), s.idProgram, s.judul,
      'https://drive.google.com/file/d/' + fileId + '/view',
      /^\d{4}-\d{2}-\d{2}$/.test(s.tanggal) ? s.tanggal : Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd'),
      /^video\//.test(s.mime) ? 'video' : 'foto', fileId];
    const row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
    sheet.getRange(row, 5).setNumberFormat('@');
    const prog = s.idProgram ? (_read(SHEETS.program).filter(function (x) { return x.ID === s.idProgram; })[0] || {}) : {};
    _antriNotif('info', '📸 Foto & video baru' + (prog['Nama Program'] ? ': ' + prog['Nama Program'] : ''),
      'Ada dokumentasi baru, liat yuk.', './#dokumentasi', 'dok-' + (s.idProgram || 'umum'));
  } finally {
    lock.releaseLock();
  }
  _hapusCache();
  return getData();
}

/* ============================ NOTIFIKASI ============================ */
/*
 * Notif ke HP lewat Firebase Cloud Messaging (project Firebase yang sama dengan Razara).
 * Setup sekali:
 * 1. Script Properties > tambah FCM_SA = isi JSON service account Firebase
 *    (salin persis dari Script Properties project Razara). JANGAN taruh di GitHub.
 * 2. Jalankan pasangPemicu() sekali dari editor, izinkan aksesnya.
 * 3. Deploy > Manage deployments > edit > New version.
 *
 * Kategori: kegiatan (alarm acara), form (form baru & tenggat),
 *           info (program baru, status, jadwal berubah, catatan, dokumentasi), adzan.
 */

const KATEGORI_NOTIF = ['kegiatan', 'form', 'info', 'adzan'];
const KOTA_ADZAN = {
  'Jakarta': 'Asia/Jakarta', 'Bogor': 'Asia/Jakarta', 'Depok': 'Asia/Jakarta',
  'Tangerang': 'Asia/Jakarta', 'Bekasi': 'Asia/Jakarta', 'Bandung': 'Asia/Jakarta',
  'Mataram': 'Asia/Makassar'
};
const ZONA_LABEL = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };
const NAMA_SHOLAT = [['Fajr', 'Subuh'], ['Dhuhr', 'Dzuhur'], ['Asr', 'Ashar'], ['Maghrib', 'Maghrib'], ['Isha', 'Isya']];
const ZONA_ACARA = 'Asia/Jakarta';   // jam acara di sheet dianggap WIB
const JAM_PENGINGAT_BESOK = '19:00'; // pengingat H-1
const JAM_PAGI = '07:00';            // pengingat hari-H kalau jam acara nggak diisi
const KUNCI_TOKEN = 'notif_token_v1';

function _prop() { return PropertiesService.getScriptProperties(); }

function _tglIndo(s) {
  const p = String(s || '').split('-');
  if (p.length !== 3) return String(s || '');
  const b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return Number(p[2]) + ' ' + b[Number(p[1]) - 1] + ' ' + p[0];
}

function _jamAcara(waktu) {
  const m = String(waktu || '').match(/(\d{1,2})[.:](\d{2})/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return '';
  return ('0' + Number(m[1])).slice(-2) + ':' + m[2];
}

/* ---------- daftar HP penerima ---------- */

function daftarNotif(payload) {
  const d = typeof payload === 'string' ? JSON.parse(payload) : (payload || {});
  const token = String(d.token || '').trim();
  if (!/^[\w:.-]{20,400}$/.test(token)) throw new Error('Token notif tidak valid.');
  const kota = KOTA_ADZAN[d.kota] ? d.kota : 'Jakarta';
  const kat = (Array.isArray(d.kategori) ? d.kategori : KATEGORI_NOTIF)
    .filter(function (k) { return KATEGORI_NOTIF.indexOf(k) > -1; });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.notif);
    if (d.old && d.old !== token) {
      const r0 = _findRow(SHEETS.notif, d.old);
      if (r0 > 0) sheet.deleteRow(r0);
    }
    const baris = [token, kota, kat.join(','), Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm')];
    let row = _findRow(SHEETS.notif, token);
    if (row < 0) row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
  } finally {
    lock.releaseLock();
  }
  CacheService.getScriptCache().remove(KUNCI_TOKEN);
  return { ok: true, kota: kota, kategori: kat };
}

function hapusNotif(token) {
  const row = _findRow(SHEETS.notif, String(token || ''));
  if (row > 0) _sheet(SHEETS.notif).deleteRow(row);
  CacheService.getScriptCache().remove(KUNCI_TOKEN);
  return { ok: true };
}

function tesNotif(token) {
  token = String(token || '').trim();
  if (_findRow(SHEETS.notif, token) < 0) throw new Error('HP ini belum terdaftar buat notif.');
  if (!_prop().getProperty('FCM_SA')) throw new Error('FCM_SA belum diisi di Script Properties.');
  const hasil = _kirimFcm([{ token: token }], [{
    kat: 'info', judul: '🔔 Notifikasi nyala!',
    isi: 'Info kegiatan, form, dan waktu adzan bakal muncul di sini.', url: './', tag: 'tes', ttl: 600
  }]);
  if (!hasil.terkirim) throw new Error('Notif gagal dikirim' + (hasil.galat ? ': ' + hasil.galat : '.'));
  return { ok: true };
}

function _daftarToken() {
  const c = CacheService.getScriptCache();
  const ada = c.get(KUNCI_TOKEN);
  if (ada) return JSON.parse(ada);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.notif);
  let list = [];
  if (sheet && sheet.getLastRow() > 1) {
    list = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues()
      .filter(function (r) { return String(r[0]).trim(); })
      .map(function (r) {
        return { token: String(r[0]).trim(), kota: String(r[1]).trim() || 'Jakarta',
          kat: String(r[2]).split(',').map(function (k) { return k.trim(); }).filter(Boolean) };
      });
  }
  try { c.put(KUNCI_TOKEN, JSON.stringify(list), 21600); } catch (e) {}
  return list;
}

/* ---------- antrian: simpan data tetap cepat, notif dikirim pemicu tiap menit ---------- */

function _antriNotif(kat, judul, isi, url, tag) {
  try {
    if (!_prop().getProperty('FCM_SA')) return;
    const lock = LockService.getScriptLock();
    const sudah = lock.hasLock();
    if (!sudah && !lock.tryLock(5000)) return;
    try {
      const p = _prop();
      let q = [];
      try { q = JSON.parse(p.getProperty('ANTRIAN_NOTIF') || '[]'); } catch (e) { q = []; }
      // notif dengan tag sama yang belum kekirim cukup satu (yang terbaru)
      q = q.filter(function (x) { return x.tag !== tag; });
      q.push({ kat: kat, judul: String(judul).slice(0, 90), isi: String(isi || '').slice(0, 220),
        url: url || './', tag: tag || kat, ttl: 86400 });
      p.setProperty('ANTRIAN_NOTIF', JSON.stringify(q.slice(-20)));
    } finally {
      if (!sudah) lock.releaseLock();
    }
  } catch (e) { /* notif cuma pelengkap, jangan bikin simpan data gagal */ }
}

function _notifProgram(baru, lama) {
  const id = baru[0], nama = baru[1] || 'Program';
  const url = './#program=' + id;
  const kapan = [baru[3] ? _tglIndo(baru[3]) : '', baru[5], baru[6]].filter(Boolean).join(' · ');
  if (!lama) {
    _antriNotif('info', '📌 Program baru: ' + nama, kapan || 'Cek detailnya di dashboard.', url, 'prog-' + id);
    return;
  }
  if (lama[8] !== baru[8]) {
    const teks = { Persiapan: 'mulai persiapan', Berjalan: 'sedang berjalan', Selesai: 'sudah selesai', Batal: 'dibatalkan', Rencana: 'kembali jadi rencana' };
    _antriNotif('info', (baru[8] === 'Batal' ? '⚠️ ' : '📣 ') + nama + ' ' + (teks[baru[8]] || ('jadi ' + baru[8])),
      kapan || 'Cek detailnya di dashboard.', url, 'prog-' + id);
    return;
  }
  if (lama[3] !== baru[3] || lama[4] !== baru[4] || lama[5] !== baru[5] || lama[6] !== baru[6]) {
    _antriNotif('info', '🗓️ Jadwal ' + nama + ' berubah', kapan || 'Cek jadwal terbarunya di dashboard.', url, 'prog-' + id);
  }
}

/* ---------- pemicu ---------- */

function pasangPemicu() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tiapMenit') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('tiapMenit').timeBased().everyMinutes(1).create();
  return 'Pemicu notif terpasang (tiap 1 menit).';
}

function copotPemicu() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'tiapMenit') ScriptApp.deleteTrigger(t);
  });
}

function tiapMenit() {
  const p = _prop();
  if (!p.getProperty('FCM_SA')) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return;
  try {
    const sekarang = new Date();
    let antri = [];
    try { antri = JSON.parse(p.getProperty('ANTRIAN_NOTIF') || '[]'); } catch (e) { antri = []; }
    if (antri.length) p.deleteProperty('ANTRIAN_NOTIF');

    const daftar = _daftarToken();
    if (!daftar.length) return;

    let terkirim = {};
    try { terkirim = JSON.parse(p.getProperty('NOTIF_TERKIRIM') || '{}'); } catch (e) { terkirim = {}; }
    const awal = JSON.stringify(terkirim);
    const pesan = antri.slice();

    _cekAdzan(daftar, pesan, terkirim, sekarang);
    // baca sheet cukup tiap 5 menit biar hemat kuota pemicu
    if (sekarang.getMinutes() % 5 === 0 || antri.length) {
      _cekKegiatan(pesan, terkirim, sekarang);
      _cekTenggatForm(pesan, terkirim, sekarang);
    }

    if (pesan.length) _kirimFcm(daftar, pesan);

    // buang catatan "sudah dikirim" yang lebih dari 3 hari
    const batas = Utilities.formatDate(new Date(sekarang.getTime() - 3 * 864e5), ZONA_ACARA, 'yyyy-MM-dd');
    Object.keys(terkirim).forEach(function (k) { if (terkirim[k] < batas) delete terkirim[k]; });
    if (JSON.stringify(terkirim) !== awal) p.setProperty('NOTIF_TERKIRIM', JSON.stringify(terkirim));
  } finally {
    lock.releaseLock();
  }
}

// true kalau waktu target sudah lewat tapi belum lebih dari `jendela` menit
function _waktunya(target, sekarang, jendela) {
  const sel = sekarang.getTime() - target.getTime();
  return sel >= 0 && sel < (jendela || 40) * 60000;
}

function _tandai(terkirim, kunci, sekarang) {
  if (terkirim[kunci]) return false;
  terkirim[kunci] = Utilities.formatDate(sekarang, ZONA_ACARA, 'yyyy-MM-dd');
  return true;
}

function _offset(zona, tanggal) {
  // "+07:00" dari zona waktu
  const z = Utilities.formatDate(new Date(tanggal + 'T12:00:00Z'), zona, 'Z'); // +0700
  return z.slice(0, 3) + ':' + z.slice(3);
}

function _jadiTanggal(tgl, jam, zona) {
  return new Date(tgl + 'T' + jam + ':00' + _offset(zona, tgl));
}

/* ---------- adzan ---------- */

function _jadwalSholat(kota, tgl) {
  const p = _prop();
  const kunci = 'ADZAN_' + kota;
  try {
    const ada = JSON.parse(p.getProperty(kunci) || 'null');
    if (ada && ada.d === tgl) return ada.t;
  } catch (e) {}
  // jangan nembak API tiap menit kalau lagi gagal
  const c = CacheService.getScriptCache();
  if (c.get('adzan_gagal_' + kota)) return null;
  try {
    const bagi = tgl.split('-');
    const url = 'https://api.aladhan.com/v1/timingsByCity/' + bagi[2] + '-' + bagi[1] + '-' + bagi[0] +
      '?city=' + encodeURIComponent(kota) + '&country=Indonesia&method=20';
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const j = JSON.parse(res.getContentText());
    const t = {};
    NAMA_SHOLAT.forEach(function (n) {
      const m = String((j.data && j.data.timings && j.data.timings[n[0]]) || '').match(/(\d{1,2}):(\d{2})/);
      if (m) t[n[1]] = ('0' + m[1]).slice(-2) + ':' + m[2];
    });
    if (Object.keys(t).length < 5) throw new Error('jadwal kurang');
    p.setProperty(kunci, JSON.stringify({ d: tgl, t: t }));
    return t;
  } catch (e) {
    c.put('adzan_gagal_' + kota, '1', 600);
    return null;
  }
}

function _cekAdzan(daftar, pesan, terkirim, sekarang) {
  const kotaAktif = {};
  daftar.forEach(function (d) { if (d.kat.indexOf('adzan') > -1) kotaAktif[d.kota] = 1; });
  Object.keys(kotaAktif).forEach(function (kota) {
    const zona = KOTA_ADZAN[kota] || 'Asia/Jakarta';
    const tgl = Utilities.formatDate(sekarang, zona, 'yyyy-MM-dd');
    const jadwal = _jadwalSholat(kota, tgl);
    if (!jadwal) return;
    Object.keys(jadwal).forEach(function (nama) {
      const target = _jadiTanggal(tgl, jadwal[nama], zona);
      if (!_waktunya(target, sekarang, 10)) return;
      if (!_tandai(terkirim, 'a|' + kota + '|' + tgl + '|' + nama, sekarang)) return;
      pesan.push({
        kat: 'adzan', kota: kota, judul: '🕌 Waktu ' + nama + ' telah tiba',
        isi: nama + ' ' + jadwal[nama] + ' ' + (ZONA_LABEL[zona] || '') + ' · ' + kota + ' dan sekitarnya. Yuk sholat dulu.',
        url: './', tag: 'adzan', ttl: 1200
      });
    });
  });
}

/* ---------- alarm kegiatan ---------- */

function _cekKegiatan(pesan, terkirim, sekarang) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.program);
  if (!sheet || sheet.getLastRow() < 2) return;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.Program.length).getValues();
  const besok = Utilities.formatDate(new Date(sekarang.getTime() + 864e5), ZONA_ACARA, 'yyyy-MM-dd');
  const hariIni = Utilities.formatDate(sekarang, ZONA_ACARA, 'yyyy-MM-dd');
  rows.forEach(function (r) {
    const id = _cell(r[0]), nama = _cell(r[1]), mulai = _cell(r[3]), status = _cell(r[8]);
    if (!id || !nama || !/^\d{4}-\d{2}-\d{2}$/.test(mulai)) return;
    if (status === 'Selesai' || status === 'Batal') return;
    const jam = _jamAcara(r[5]), lokasi = _cell(r[6]);
    const url = './#program=' + id;

    if (mulai === besok) {
      const t = _jadiTanggal(hariIni, JAM_PENGINGAT_BESOK, ZONA_ACARA);
      if (_waktunya(t, sekarang) && _tandai(terkirim, 'k1|' + id + '|' + mulai, sekarang)) {
        pesan.push({ kat: 'kegiatan', judul: '⏰ Besok: ' + nama,
          isi: [jam ? 'Mulai ' + jam + ' WIB' : _tglIndo(mulai), lokasi].filter(Boolean).join(' · ') + '. Jangan lupa konfirmasi hadir di aplikasi ya!',
          url: url, tag: 'acara-' + id, ttl: 43200 });
      }
    }
    if (mulai === hariIni) {
      if (jam) {
        const t = new Date(_jadiTanggal(mulai, jam, ZONA_ACARA).getTime() - 3600000);
        if (_waktunya(t, sekarang) && _tandai(terkirim, 'k0|' + id + '|' + mulai, sekarang)) {
          pesan.push({ kat: 'kegiatan', judul: '⏰ 1 jam lagi: ' + nama,
            isi: ['Mulai ' + jam + ' WIB', lokasi].filter(Boolean).join(' · ') + '. Siap-siap berangkat, nanti absen pakai kode hadir ya!',
            url: url, tag: 'acara-' + id, ttl: 3600 });
        }
      } else {
        const t = _jadiTanggal(mulai, JAM_PAGI, ZONA_ACARA);
        if (_waktunya(t, sekarang) && _tandai(terkirim, 'k0|' + id + '|' + mulai, sekarang)) {
          pesan.push({ kat: 'kegiatan', judul: '📅 Hari ini: ' + nama,
            isi: (lokasi ? lokasi + '. ' : '') + 'Cek rundown dan persiapannya di dashboard.',
            url: url, tag: 'acara-' + id, ttl: 21600 });
        }
      }
    }
  });
}

function _cekTenggatForm(pesan, terkirim, sekarang) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.form);
  if (!sheet || sheet.getLastRow() < 2) return;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.Form.length).getValues();
  const hariIni = Utilities.formatDate(sekarang, ZONA_ACARA, 'yyyy-MM-dd');
  const besok = Utilities.formatDate(new Date(sekarang.getTime() + 864e5), ZONA_ACARA, 'yyyy-MM-dd');
  const t = _jadiTanggal(hariIni, JAM_PENGINGAT_BESOK, ZONA_ACARA);
  if (!_waktunya(t, sekarang)) return;
  rows.forEach(function (r) {
    const id = _cell(r[0]), judul = _cell(r[1]), status = _cell(r[4]), tenggat = _cell(r[5]);
    if (!id || status === 'Tutup' || tenggat !== besok || _cell(r[7]) === 'Tidak') return;
    if (!_tandai(terkirim, 'f1|' + id + '|' + tenggat, sekarang)) return;
    pesan.push({ kat: 'form', judul: '📝 Form "' + judul + '" ditutup besok',
      isi: 'Belum isi? Yuk isi sekarang. Kalau sudah, abaikan aja.', url: './#form=' + id, tag: 'form-' + id, ttl: 43200 });
  });
}

/* ---------- kirim ke Firebase ---------- */

function _b64url(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }

function _aksesFcm(sa) {
  const c = CacheService.getScriptCache();
  const ada = c.get('fcm_akses');
  if (ada) return ada;
  const now = Math.floor(Date.now() / 1000);
  const kepala = _b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const klaim = _b64url(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600
  }));
  const ttd = _b64url(Utilities.computeRsaSha256Signature(kepala + '.' + klaim, sa.private_key));
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: kepala + '.' + klaim + '.' + ttd }
  });
  const j = JSON.parse(res.getContentText() || '{}');
  if (!j.access_token) throw new Error('Gagal login ke Firebase: ' + (j.error_description || j.error || res.getResponseCode()));
  c.put('fcm_akses', j.access_token, 3000);
  return j.access_token;
}

/**
 * Kirim tiap pesan ke HP yang nyalain kategorinya (adzan: cuma HP dengan kota yang sama).
 * Token yang sudah mati (aplikasi dihapus / izin dicabut) otomatis dibuang.
 */
function _kirimFcm(daftar, pesan) {
  let sa;
  try { sa = JSON.parse(_prop().getProperty('FCM_SA') || ''); } catch (e) { return { terkirim: 0, galat: 'FCM_SA bukan JSON yang benar' }; }
  const akses = _aksesFcm(sa);
  const url = 'https://fcm.googleapis.com/v1/projects/' + sa.project_id + '/messages:send';
  const req = [], tujuan = [];
  pesan.forEach(function (m) {
    daftar.forEach(function (d) {
      if (d.kat && m.kat && d.kat.indexOf(m.kat) === -1) return;
      if (m.kota && d.kota !== m.kota) return;
      tujuan.push(d.token);
      req.push({
        url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + akses },
        payload: JSON.stringify({ message: {
          token: d.token,
          data: { title: m.judul, body: m.isi || '', url: m.url || './', tag: m.tag || m.kat || 'info', kat: m.kat || '' },
          webpush: { headers: { Urgency: 'high', TTL: String(m.ttl || 86400) } }
        } })
      });
    });
  });
  let ok = 0, galat = '';
  const mati = {};
  for (let i = 0; i < req.length; i += 50) {
    const hasil = UrlFetchApp.fetchAll(req.slice(i, i + 50));
    hasil.forEach(function (res, k) {
      const kode = res.getResponseCode();
      if (kode === 200) { ok++; return; }
      const teks = res.getContentText() || '';
      galat = galat || (kode + ' ' + teks.slice(0, 160));
      if (kode === 404 || /UNREGISTERED|SENDER_ID_MISMATCH|registration token is not a valid/i.test(teks)) mati[tujuan[i + k]] = 1;
    });
  }
  const buang = Object.keys(mati);
  if (buang.length) {
    const sheet = _sheet(SHEETS.notif);
    buang.forEach(function (t) { const r = _findRow(SHEETS.notif, t); if (r > 0) sheet.deleteRow(r); });
    CacheService.getScriptCache().remove(KUNCI_TOKEN);
  }
  return { terkirim: ok, galat: galat, dibuang: buang.length };
}

/* ============================ USULAN KEGIATAN ============================ */
// Semua anggota bisa ngusulin kegiatan (tanpa kode). Pengurus yang nerima / nolak.

const PJ_USULAN = ['Siap, saya yang pegang', 'Siap bantu, tapi bukan PJ', 'Belum bisa'];

function kirimUsulan(payload) {
  const d = typeof payload === 'string' ? JSON.parse(payload) : (payload || {});
  const t = function (v, n) { return String(v || '').trim().slice(0, n); };
  const nama = t(d.nama, 60), kegiatan = t(d.kegiatan, 120);
  if (!nama) throw new Error('Nama kamu belum diisi.');
  if (!kegiatan) throw new Error('Nama kegiatan belum diisi.');
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(d.tanggal || '') ? d.tanggal : '';
  const baris = [
    _newId('US'), Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm'), nama, kegiatan,
    KATEGORI_LIST.indexOf(d.kategori) > -1 ? d.kategori : 'Lainnya', tgl, t(d.jam, 40), t(d.lokasi, 120),
    PJ_USULAN.indexOf(d.pj) > -1 ? d.pj : '', t(d.detail, 1500), 'Baru', ''
  ];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.usulan);
    const row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, baris.length).setValues([baris]);
    sheet.getRange(row, 2).setNumberFormat('@');
    sheet.getRange(row, 6, 1, 2).setNumberFormat('@');
  } finally {
    lock.releaseLock();
  }
  _antriNotif('info', '💡 Usulan kegiatan: ' + kegiatan, 'Diusulkan ' + nama + (tgl ? ' · ' + _tglIndo(tgl) : '') + '. Cek di halaman Program.',
    './#usulan', 'usulan');
  return getData();
}

function _tandaiUsulan(id, status, idProgram) {
  const row = _findRow(SHEETS.usulan, id);
  if (row < 0) return;
  const sheet = _sheet(SHEETS.usulan);
  sheet.getRange(row, 11).setValue(status);
  if (idProgram !== undefined) sheet.getRange(row, 12).setValue(idProgram || '');
}

function statusUsulan(id, status, kode) {
  _guard(kode);
  if (['Baru', 'Diterima', 'Ditolak'].indexOf(status) === -1) throw new Error('Status usulan tidak dikenal.');
  if (_findRow(SHEETS.usulan, id) < 0) throw new Error('Usulan tidak ditemukan.');
  _tandaiUsulan(id, status, status === 'Baru' ? '' : undefined);
  return getData();
}

function hapusUsulan(id, kode) {
  _guard(kode);
  const row = _findRow(SHEETS.usulan, id);
  if (row > 0) _sheet(SHEETS.usulan).deleteRow(row);
  return getData();
}

/* ============================ KEHADIRAN ============================ */
/*
 * - RSVP: anggota konfirmasi Hadir / Ragu / Tidak sebelum acara.
 * - Absen: di hari acara, anggota masukin kode 4 angka dari HP pengurus.
 *   Kode berganti tiap 30 detik (HMAC dari kunci rahasia per program), jadi
 *   nggak bisa dititip dari rumah. Kunci cuma dikasih ke pengurus.
 * - Pengurus bisa absen manual (HP anggota mati, lupa, dll).
 */

const RSVP_LIST = ['Hadir', 'Ragu', 'Tidak'];
const DETIK_KODE = 30;
const BATAS_SALAH_ABSEN = 5;

function _namaAnggota(nama) {
  nama = String(nama || '').trim();
  const a = _read(SHEETS.anggota).filter(function (x) { return x.Nama === nama && x.Aktif !== 'Tidak'; })[0];
  if (!a) throw new Error('Nama "' + nama + '" nggak ada di daftar anggota aktif.');
  return a.Nama;
}

function _program(id) {
  const p = _read(SHEETS.program).filter(function (x) { return x.ID === id; })[0];
  if (!p) throw new Error('Program tidak ditemukan.');
  return p;
}

function _simpanHadir(idProgram, nama, ubah) {
  const lock = LockService.getScriptLock();
  const sudah = lock.hasLock();
  if (!sudah) lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.hadir);
    const n = sheet.getLastRow() - 1;
    let row = -1, lama = ['', idProgram, nama, '', '', '', ''];
    if (n > 0) {
      const v = sheet.getRange(2, 1, n, 7).getValues();
      for (let i = 0; i < v.length; i++) {
        if (String(v[i][1]).trim() === idProgram && String(v[i][2]).trim() === nama) { row = i + 2; lama = v[i].map(_cell); break; }
      }
    }
    if (!lama[0]) lama[0] = _newId('HD');
    ubah(lama);
    if (row < 0) row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, 7).setValues([lama]);
    sheet.getRange(row, 6).setNumberFormat('@');
  } finally {
    if (!sudah) lock.releaseLock();
  }
}

function rsvp(idProgram, nama, pilihan) {
  nama = _namaAnggota(nama);
  const p = _program(idProgram);
  if (RSVP_LIST.indexOf(pilihan) === -1) throw new Error('Pilihan tidak dikenal.');
  if (p.Status === 'Selesai' || p.Status === 'Batal') throw new Error('Program ini sudah ' + p.Status.toLowerCase() + '.');
  _simpanHadir(idProgram, nama, function (r) { r[3] = pilihan; });
  return getData();
}

function _rahasiaHadir() {
  const p = _prop();
  let r = p.getProperty('RAHASIA_HADIR');
  if (!r) { r = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('RAHASIA_HADIR', r); }
  return r;
}

function _hex(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function _kunciProgram(idProgram) {
  return _hex(Utilities.computeHmacSha256Signature(String(idProgram), _rahasiaHadir()));
}

// kode 4 angka untuk satu "slot" waktu 30 detik (sama persis dengan hitungan di aplikasi)
function _kodeSlot(kunci, slot) {
  const b = Utilities.computeHmacSha256Signature(String(slot), kunci);
  const angka = ((b[0] & 255) * 16777216 + (b[1] & 255) * 65536 + (b[2] & 255) * 256 + (b[3] & 255)) % 10000;
  return ('000' + angka).slice(-4);
}

/** Pengurus ambil kunci buat nampilin kode hadir di HP-nya. */
function kunciHadir(idProgram, kode) {
  _guard(kode);
  _program(idProgram);
  return { kunci: _kunciProgram(idProgram), detik: DETIK_KODE };
}

function _hariAcara(p) {
  const hariIni = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd');
  const mulai = p['Tanggal Mulai'], selesai = p['Tanggal Selesai'] || mulai;
  return !!mulai && hariIni >= mulai && hariIni <= selesai;
}

function absen(idProgram, nama, kodeHadir) {
  nama = _namaAnggota(nama);
  const p = _program(idProgram);
  if (p.Status === 'Batal') throw new Error('Program ini dibatalkan.');
  if (!_hariAcara(p)) throw new Error('Absen cuma bisa di hari acara.');
  const c = CacheService.getScriptCache();
  const kunciSalah = 'absen_salah_' + idProgram + '_' + nama;
  const salah = Number(c.get(kunciSalah) || 0);
  if (salah >= BATAS_SALAH_ABSEN) throw new Error('Kebanyakan salah kode. Tunggu 10 menit atau minta pengurus absenin manual.');
  const k = String(kodeHadir || '').replace(/\D/g, '');
  const kunci = _kunciProgram(idProgram);
  const slot = Math.floor(Date.now() / 1000 / DETIK_KODE);
  const cocok = [slot, slot - 1, slot + 1].some(function (s) { return _kodeSlot(kunci, s) === k; });
  if (!cocok) {
    c.put(kunciSalah, String(salah + 1), 600);
    throw new Error('Kode salah atau sudah ganti. Coba lihat kode terbaru di HP pengurus.');
  }
  c.remove(kunciSalah);
  const waktu = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm');
  _simpanHadir(idProgram, nama, function (r) {
    if (r[4] === 'Ya') return;
    r[4] = 'Ya'; r[5] = waktu; r[6] = 'kode';
    if (!r[3]) r[3] = 'Hadir';
  });
  return getData();
}

function absenManual(idProgram, nama, hadir, kode) {
  _guard(kode);
  nama = String(nama || '').trim();
  if (!nama) throw new Error('Nama kosong.');
  _program(idProgram);
  const waktu = Utilities.formatDate(new Date(), _tz(), 'yyyy-MM-dd HH:mm');
  _simpanHadir(idProgram, nama, function (r) {
    if (hadir) { if (r[4] !== 'Ya') { r[4] = 'Ya'; r[5] = waktu; r[6] = 'manual'; } }
    else { r[4] = ''; r[5] = ''; r[6] = ''; }
  });
  return getData();
}

/* ============================ FOTO PROFIL ============================ */
// Foto profil disimpan langsung di sel spreadsheet (sudah dikecilin di HP, ±20 KB),
// jadi nggak perlu Google Drive dan nggak ada urusan izin akses.
const BATAS_FOTO = 45000; // batas aman isi satu sel (maks 50.000 karakter)

function _fotoAman(f) {
  f = String(f || '').trim();
  if (!f) return '';
  if (/^https?:\/\//i.test(f)) return f.slice(0, 500);
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(f)) {
    if (f.length > BATAS_FOTO) throw new Error('Foto masih kebesaran, coba foto lain.');
    return f;
  }
  throw new Error('Format foto tidak dikenal.');
}

/** Anggota ganti foto profilnya sendiri (tanpa kode pengurus). */
function gantiFotoSaya(nama, foto) {
  nama = _namaAnggota(nama);
  const isi = _fotoAman(foto);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = _sheet(SHEETS.anggota);
    const v = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1).getValues();
    for (let i = 0; i < v.length; i++) {
      if (String(v[i][0]).trim() === nama) { sheet.getRange(i + 2, 6).setValue(isi); break; }
    }
  } finally {
    lock.releaseLock();
  }
  return getData();
}
