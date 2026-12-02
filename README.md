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

File `.apk` dibuat otomatis oleh GitHub Actions (`.github/workflows/apk.yml`) dan ditaruh di halaman Releases.
Link download yang selalu mengarah ke versi terbaru:
https://github.com/my-razara/mentoring/releases/latest/download/Mentoring-AI.apk

Build ulang manual: tab Actions > Build APK > Run workflow. Butuh dua secret di Settings > Secrets and variables > Actions:
`ANDROID_KEYSTORE_BASE64` dan `ANDROID_KEYSTORE_PASSWORD`. File kunci aslinya simpan di tempat aman, jangan di-commit;
kalau hilang, APK baru nggak bisa dipasang di atas yang lama.
Aplikasi hasil install/APK tetap ambil tampilan terbaru dari GitHub, jadi nggak perlu install ulang tiap update.

## Form

Pengurus bisa bikin form (mirip Google Form) di menu Form: jawaban singkat, paragraf, pilihan ganda, centang, dan tanggal.
Link form dibagikan lewat tombol "Bagikan link"; siapa pun bisa mengisi tanpa login. Jawaban masuk ke sheet `Jawaban`
dan hanya bisa dilihat pengurus (rekap + download CSV). Sheet `Form` dan `Jawaban` dibuat otomatis.

Notifikasi email tiap ada jawaban: isi Script Properties `EMAIL_NOTIF` dengan alamat tujuan, lalu jalankan
fungsi `tesEmailNotif` sekali dari editor Apps Script untuk memberi izin kirim email.
