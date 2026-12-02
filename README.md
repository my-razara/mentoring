# Dashboard Mentoring Ashabul Istiqomah

Tampilan dashboard di GitHub Pages, data tetap di Google Spreadsheet lewat Apps Script.

## Isi repo

- `index.html` — tampilan dashboard
- `config.js` — URL web app Apps Script
- `Code.gs` — salinan kode Apps Script (API ke spreadsheet), dipaste manual ke editor Apps Script

## Setup

1. Buka spreadsheet mentoring > Ekstensi > Apps Script.
2. Ganti isi `Code.gs` dengan file `Code.gs` di repo ini, simpan. File HTML `Index` boleh dihapus.
3. Project Settings (ikon gerigi) > Script Properties > Add script property:
   nama `KODE_PENGURUS`, nilai kode rahasia pengurus. Kode ini sengaja tidak ditulis di repo.
4. Deploy > Manage deployments > edit deployment yang ada (ikon pensil):
   - Version: New version
   - Execute as: Me
   - Who has access: **Anyone**
5. Copy URL yang berakhiran `/exec`, tempel ke `config.js`.
6. Di GitHub: Settings > Pages > Source: Deploy from a branch > `main` / root.

Kalau ada perubahan di `Code.gs`, tetap harus deploy versi baru di Apps Script. Perubahan tampilan cukup push ke GitHub.

## Keamanan

- Kode pengurus hanya disimpan di Script Properties, jangan pernah ditulis ke file di repo.
- Salah memasukkan kode 8 kali berturut-turut mengunci mode pengurus selama 10 menit.

## Jadi aplikasi

Dashboard ini bisa di-install seperti aplikasi (PWA):

- **Android (Chrome):** buka dashboard, pencet "Install" di kartu atas halaman Program, atau menu titik tiga > Install aplikasi.
- **Laptop (Chrome/Edge):** tombol "Install aplikasi" di bawah sidebar, atau ikon install di address bar.
- **iPhone (Safari):** tombol Share > Add to Home Screen.

Nggak perlu file `.apk`: cara install di atas sama seperti aplikasi Dara dan aplikasi kantor.
Aplikasi hasil install/APK tetap ambil tampilan terbaru dari GitHub, jadi nggak perlu install ulang tiap update.

## Form

Pengurus bisa bikin form (mirip Google Form) di menu Form: jawaban singkat, paragraf, pilihan ganda, centang, dan tanggal.
Link form dibagikan lewat tombol "Bagikan link"; siapa pun bisa mengisi tanpa login. Jawaban masuk ke sheet `Jawaban`
dan hanya bisa dilihat pengurus (rekap + download CSV). Sheet `Form` dan `Jawaban` dibuat otomatis.


## Notifikasi (alarm kegiatan, form, info, adzan)

Notif dikirim lewat Firebase Cloud Messaging (project Firebase yang sama dengan Razara).

1. Apps Script > Project Settings > Script Properties: tambah `FCM_SA` berisi JSON
   service account Firebase (salin dari Script Properties project Razara). Jangan taruh di GitHub.
2. Paste `Code.gs` terbaru, lalu jalankan `pasangPemicu` sekali dari editor dan izinkan aksesnya.
3. Deploy > Manage deployments > edit > New version.
4. Tiap anggota buka dashboard > Lainnya > Notifikasi > Nyalakan.
   Di iPhone, pasang dulu ke Layar Utama lewat Safari.

Jadwal: info/form dikirim paling lambat 1 menit setelah disimpan; alarm kegiatan H-1 jam 19.00 WIB
dan 1 jam sebelum mulai (jam 07.00 kalau jam acara kosong); pengingat form H-1 jam 19.00;
adzan sesuai kota (jadwal Kemenag dari aladhan.com). Daftar HP tersimpan di sheet `Notif`.

## Upload foto & video dokumentasi

Foto/video yang diupload dari halaman Dokumentasi masuk ke folder Google Drive, satu subfolder per program.

1. Script Properties: tambah `FOLDER_DOKUMENTASI` = ID folder induk (bagian setelah `/folders/` di link folder).
   Akun yang deploy Apps Script harus jadi Editor folder itu.
2. Paste `Code.gs` terbaru, jalankan fungsi apa saja sekali dari editor (misal `pasangPemicu`) lalu izinkan akses Drive.
3. Deploy > Manage deployments > edit > New version.

Foto otomatis dikecilkan (maks 2048 px), video dikirim per 3 MB (maks 300 MB per file).
File yang diupload memakai kuota Drive akun yang deploy. Hapus dokumentasi (pengurus) ikut membuang file ke Sampah Drive.

### Upload langsung ke Drive akun mentoring (disarankan)

Biar file dimiliki dan memakai kuota akun email mentoring (bukan akun pribadi ketua),
pasang script kecil `apps-script-upload/Upload.gs` di akun mentoring (petunjuk ada di atas file itu),
lalu isi `window.UPLOAD_URL` di `config.js` dengan URL /exec-nya. Folder dokumentasi tetap harus
dibagikan (Editor) ke akun yang deploy API utama, supaya dashboard bisa mencatat dan membagikan file.
