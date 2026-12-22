# Panduan Deploy GitHub → Netlify & Backup Database Google Drive

Aplikasi **AL IKHLASH ACADEMIC SYSTEM** sudah dilengkapi konfigurasi siap pakai untuk Netlify (`netlify.toml`, `public/_redirects`, dukungan variabel lingkungan `VITE_FIREBASE_*`, serta fitur **Backup & Restore Database langsung ke Google Drive**).

---

## Tahap 1 — Hubungkan & Push Kode ke GitHub

1. Klik tombol **GitHub** di panel AI Studio (atau tombol inline di chat) untuk menghubungkan akun GitHub Anda.
2. Buat repository baru (disarankan **Private**), misalnya: `al-ikhlash-academic-system`.
3. Lakukan **Push / Sync** agar seluruh kode (termasuk `netlify.toml`, `public/_redirects`, dan `firebase-applet-config.json`) masuk ke branch `main`.

> **Catatan keamanan:** File `.env*` sudah diabaikan otomatis oleh `.gitignore`. Jangan pernah menaruh `GEMINI_API_KEY` di frontend atau commit file rahasia ke GitHub.

---

## Tahap 2 — Deploy ke Netlify

1. Buka [app.netlify.com](https://app.netlify.com) dan login (bisa langsung menggunakan akun GitHub).
2. Klik **Add new site → Import an existing project → GitHub**.
3. Pilih repository `al-ikhlash-academic-system`.
4. Pastikan pengaturan build (otomatis terbaca dari `netlify.toml`):
   - **Branch**: `main`
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
   - **Node version**: `22`
5. *(Opsional)* Jika Anda ingin memakai project Firebase milik sekolah sendiri, tambahkan variabel berikut di **Site configuration → Environment variables** (lihat `.env.example`):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_DATABASE_ID`
   *(Jika dikosongkan, aplikasi otomatis memakai `firebase-applet-config.json` bawaan.)*
6. Klik **Deploy site**. Setelah selesai, catat domain Netlify Anda (contoh: `https://al-ikhlash-school.netlify.app`).

---

## Tahap 3 — Daftarkan Domain Netlify di Firebase & Google Cloud (Wajib untuk Login Google & Backup Drive)

Agar pop-up login Google dan **Backup Database ke Google Drive** berjalan di domain Netlify:

### A. Firebase Authentication
1. Buka [console.firebase.google.com](https://console.firebase.google.com) → pilih project Firebase aplikasi.
2. Masuk ke **Authentication → Sign-in method** → aktifkan **Email/Password** (agar guru, koordinator & siswa bisa login dari browser mana pun dengan username/password tanpa login Google).
3. Masuk ke **Authentication → Settings → Authorized domains**.
4. Klik **Add domain** → masukkan domain Netlify Anda **tanpa** `https://` (contoh: `al-ikhlash-school.netlify.app`).

### B. Google Cloud OAuth & Drive API
1. Buka [console.cloud.google.com](https://console.cloud.google.com) → pilih project yang sama.
2. Pastikan **Google Drive API** dalam status **Enabled** (menu *APIs & Services → Library*).
3. Masuk ke **APIs & Services → Credentials → OAuth 2.0 Client IDs**.
4. Pada **Authorized JavaScript origins**, tambahkan:
   - `https://al-ikhlash-school.netlify.app` *(ganti dengan URL Netlify Anda)*
5. Klik **Save**.

---

## Tahap 4 — Aktifkan Mode Produksi & Backup Database ke Google Drive

1. Buka URL Netlify aplikasi Anda dan login sebagai **Administrator**.
2. Untuk mulai menggunakan data sekolah asli:
   - Buka **Pengaturan → Manajemen Pengguna / Mode Demo** lalu nonaktifkan Mode Demo atau bersihkan data demonstrasi.
3. Untuk melakukan **Backup Database ke Google Drive**:
   - Buka menu **Pengaturan → Backup & Arsip**.
   - Pada kartu **Backup Database ke Google Drive**, klik **Hubungkan Google Drive** dan pilih akun Google sekolah.
   - Klik **Buat Backup Sekarang**, lalu klik **Unggah Backup Terbaru** (atau tombol **Drive** pada baris riwayat backup).
   - File backup `.json` terverifikasi (lengkap dengan checksum) otomatis tersimpan di folder:
     `AL IKHLASH ACADEMIC SYSTEM / Backups Database`
   - Untuk memulihkan kapan saja (termasuk di perangkat baru), klik **Muat Daftar Drive → Pulihkan**. Sistem otomatis membuat *Backup Keselamatan Pra-Pemulihan* terlebih dahulu.

---

## Catatan Penyimpanan

- **Mode Demo / Lokal di Netlify**: Data tersimpan penuh di browser (`localStorage`) dan tetap dapat diunduh sebagai file `.json` maupun dibackup langsung ke Google Drive.
- **Mode Cloud (Firebase Firestore)**: Login menggunakan akun Google untuk sinkronisasi data lintas perangkat secara real-time.
- **Fitur AI Server-side (`/api/ai/*`)**: Berjalan saat memakai server Node/Express (`server.ts`). Di Netlify statis, seluruh fitur manajemen sekolah, absensi QR, rapor, Firebase, PWA, dan backup Google Drive berjalan penuh tanpa server tambahan.
