/**
 * Script UPLOAD dokumentasi Ashabul Istiqomah — dipasang di akun EMAIL MENTORING.
 * Foto/video dari dashboard langsung masuk ke Google Drive akun mentoring
 * (pakai kuota & kepemilikan akun mentoring, bukan akun pribadi ketua).
 *
 * Pasang (login pakai akun mentoring):
 * 1. script.google.com > Proyek baru > beri nama "Upload Dokumentasi Mentoring"
 * 2. Paste file ini ke Code.gs
 * 3. Project Settings > Script Properties > FOLDER_DOKUMENTASI = ID folder Dokumentasi
 * 4. Pilih fungsi tesIzin > Run > izinkan akses Drive
 * 5. Deploy > New deployment > Web app: Execute as Me, Who has access: Anyone
 * 6. Kirim URL /exec-nya ke repo (config.js: window.UPLOAD_URL)
 */

const BATAS_MB = 300;
const POTONG = 3 * 1024 * 1024; // kelipatan 256 KB (syarat upload resumable)

function _json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() { return _json({ ok: true, pesan: 'Script upload dokumentasi aktif.' }); }

function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.fn === 'mulai') return _json({ ok: true, data: mulai(b) });
    if (b.fn === 'potong') return _json({ ok: true, data: potong(b) });
    throw new Error('Perintah tidak dikenal.');
  } catch (err) {
    return _json({ ok: false, error: err.message || String(err) });
  }
}

function _induk() {
  const id = String(PropertiesService.getScriptProperties().getProperty('FOLDER_DOKUMENTASI') || '').trim();
  if (!id) throw new Error('FOLDER_DOKUMENTASI belum diisi di script upload.');
  return DriveApp.getFolderById(id);
}

function _album(nama) {
  nama = String(nama || 'Lain-lain').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Lain-lain';
  const p = PropertiesService.getScriptProperties();
  let peta = {};
  try { peta = JSON.parse(p.getProperty('ALBUM') || '{}'); } catch (e) { peta = {}; }
  if (peta[nama]) {
    try { const f = DriveApp.getFolderById(peta[nama]); if (!f.isTrashed()) return f; } catch (e) {}
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const induk = _induk();
    const ada = induk.getFoldersByName(nama);
    const f = ada.hasNext() ? ada.next() : induk.createFolder(nama);
    peta[nama] = f.getId();
    p.setProperty('ALBUM', JSON.stringify(peta));
    return f;
  } finally {
    lock.releaseLock();
  }
}

function mulai(d) {
  const mime = String(d.mime || '').toLowerCase();
  if (!/^(image|video)\//.test(mime)) throw new Error('Cuma bisa upload foto atau video.');
  const ukuran = Number(d.ukuran);
  if (!(ukuran > 0)) throw new Error('File kosong.');
  if (ukuran > BATAS_MB * 1024 * 1024) throw new Error('File terlalu besar (maks ' + BATAS_MB + ' MB). Kirim lewat link aja.');
  const folder = _album(d.album);
  const nama = String(d.nama || 'dokumentasi').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 120);
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime,
      'X-Upload-Content-Length': String(ukuran) },
    payload: JSON.stringify({ name: nama, parents: [folder.getId()], description: 'Upload dari dashboard Ashabul Istiqomah' })
  });
  const h = res.getHeaders();
  const lok = h['Location'] || h['location'];
  if (res.getResponseCode() !== 200 || !lok) throw new Error('Gagal mulai upload ke Drive (' + res.getResponseCode() + ').');
  const sesi = Utilities.getUuid();
  CacheService.getScriptCache().put('up_' + sesi, JSON.stringify({ url: lok, ukuran: ukuran, mime: mime }), 21600);
  return { sesi: sesi, potong: POTONG };
}

function potong(d) {
  const c = CacheService.getScriptCache();
  const raw = c.get('up_' + String(d.sesi || ''));
  if (!raw) throw new Error('Sesi upload habis, coba upload ulang.');
  const s = JSON.parse(raw);
  const awal = Number(d.mulai);
  const isi = Utilities.base64Decode(String(d.data || ''));
  if (!isi.length || isi.length > POTONG || awal < 0 || awal + isi.length > s.ukuran) throw new Error('Potongan file tidak valid.');
  const akhir = awal + isi.length - 1;
  const res = UrlFetchApp.fetch(s.url, {
    method: 'put', contentType: s.mime, payload: isi, muteHttpExceptions: true, followRedirects: false,
    headers: { 'Content-Range': 'bytes ' + awal + '-' + akhir + '/' + s.ukuran }
  });
  const kode = res.getResponseCode();
  if (kode === 308) return { lanjut: true, diterima: akhir + 1 };
  if (kode !== 200 && kode !== 201) throw new Error('Upload ke Drive gagal (' + kode + ').');
  const fileId = JSON.parse(res.getContentText()).id;
  c.remove('up_' + d.sesi);
  let dibagi = true;
  try { DriveApp.getFileById(fileId).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { dibagi = false; }
  return { fileId: fileId, dibagi: dibagi };
}

/** Jalankan sekali dari editor buat ngasih izin & ngecek folder. */
function tesIzin() {
  const f = _induk();
  Logger.log('Folder OK: ' + f.getName());
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  });
  Logger.log('Siap. Sekarang Deploy > New deployment > Web app.');
}
