# MUTI-RAB Frontend

Frontend Sistem Informasi Pengelolaan Rancangan Anggaran Biaya (RAB)
**SMK Muhammadiyah 3 Terpadu Pekanbaru**, dibuat dari desain UI/UX Google Stitch.

Tahap ini adalah **tahap penyelesaian sistem**: seluruh alur inti
sudah tersimpan asli di database Supabase.
Tampilannya lengkap 18 layar, **data pagu anggaran sudah diambil asli
dari database Supabase** (tabel `pagu_anggaran`), **login memakai akun
sungguhan Supabase Auth** yang terhubung ke profil di tabel `pengguna`,
dan **pengajuan RAB beserta rincian itemnya tersimpan asli** di tabel
`pengajuan_rab` dan `detail_rab`: Staf/Guru membuat draft dan mengajukan,
daftar pengajuan RAB/Laporan tiap peran membaca data database sesuai cakupannya
(Staf/Guru miliknya, Waka bidangnya, Bendahara dan Kepala Sekolah semua
bidang), termasuk cetak per pengajuan dan Export Excel, dan **keputusan
verifikasi Waka (Setujui/Revisi/Tolak) beserta catatannya tersimpan asli**
di tabel `verifikasi` sambil mengubah status pengajuan. Pengajuan
berstatus Revisi kembali ke Staf/Guru untuk diperbaiki dan diajukan
ulang; yang Ditolak berakhir dan pengaju membuat pengajuan baru.
Pengajuan berstatus Diajukan atau Revisi dapat **ditarik kembali oleh
pengajunya sendiri** (tombol Tarik Pengajuan di Pengajuan RAB Staf/Guru,
alasan penarikan wajib diisi) menjadi status **Ditarik Pengaju**:
hilang dari daftar tunggu Waka, riwayat dan alasannya tetap tercatat,
pagu tidak berubah, dan yang sudah Terverifikasi tidak bisa ditarik.
Fitur ini membutuhkan skrip `Fitur_Tarik_Pengajuan_MUTI-RAB.sql`
dijalankan sekali di SQL Editor Supabase (kolom `alasan_penarikan`,
status `ditarik`, dan kebijakan RLS penarikan).
Catatan keputusan terakhir tampil di daftar Pengajuan RAB Staf/Guru dan
Verifikasi RAB Waka,
laporan, dan cetak per pengajuan. **Revisi peran pagu 21 Desember 2026:**
Waka menyusun **Perencanaan Anggaran** bidangnya sendiri per **Kegiatan**
per semester (tabel `kegiatan_alokasi_pagu`): di dalam tiap kegiatan
dirincikan kebutuhan beserta **jumlah anggarannya langsung** di tabel
`detail_alokasi_pagu` (`kebutuhan` + `jumlah_anggaran`, **tanpa
volume/satuan/harga satuan**; volume hanya ada di rincian item RAB
guru), subtotal per kegiatan adalah jumlah rincian itu, lalu Total
Pagu Diajukan adalah jumlah subtotal semua kegiatan, dan pagu itu
diajukan; **Kepala Sekolah memverifikasi pagu** semua
bidang (Setujui Pagu / Minta Revisi dengan catatan), melihat semua
anggaran, serta melihat dan mencetak laporan; **Bendahara hanya
memantau** dan melihat rincian anggaran terpakai,
tidak menetapkan/mengedit pagu dan tidak memverifikasi apa pun. Status
pagu: draft, diajukan, disetujui, revisi; pagu yang sedang diajukan
bisa **ditarik kembali oleh Waka** (tombol Tarik Pengajuan Pagu,
alasan wajib) menjadi draft untuk diedit dan diajukan ulang, alasan
penarikannya tampil di Waka dan Kepala Sekolah, sedangkan pagu yang
sudah disetujui terkunci sampai Kepala Sekolah meminta revisi dan
tidak bisa ditarik sepihak. Fitur tarik pagu membutuhkan skrip
`Tarik_Pengajuan_Pagu_MUTI-RAB.sql` (SQL 13) dijalankan sekali di SQL
Editor Supabase (kolom `alasan_penarikan_pagu`, kebijakan RLS dan
trigger transisi diajukan ke draft); dan pengajuan RAB guru
hanya bisa diajukan ke bidang yang pagunya disetujui. Fitur ini
membutuhkan skrip `Revisi_Peran_Pagu_MUTI-RAB.sql` (SQL 08) dan
`Alokasi_Per_Kegiatan_MUTI-RAB.sql` (SQL 09) dijalankan sekali di SQL
Editor Supabase, tabel `detail_alokasi_pagu` diekspos di Data API
(7 of 7) lalu `kegiatan_alokasi_pagu` diekspos (8 of 8). SQL 09
mengosongkan pagu menjadi Rp 0 status draft pada jalan pertamanya
supaya Waka menyusun kegiatannya dari nol; pengguna, pengajuan,
verifikasi, laporan, dan `total_terpakai` riwayat tidak dihapus, dan
sisa pagu tidak ditampilkan negatif. **Logika anggaran kegiatan:**
tiap kegiatan punya **semester** (Ganjil/Genap) dan anggaran sendiri
per semester. Guru tetap mengajukan RAB langsung ke Waka tujuan
**tanpa memilih kegiatan**; Waka saat menyetujui wajib memilih
**Sumber Anggaran Kegiatan**, total RAB divalidasi terhadap sisa
kegiatan itu, dan setelah terverifikasi sisa kegiatan sumber serta
sisa pagu bidang berkurang sedangkan kegiatan lain tidak. Waka bisa
**mengalihkan** kelebihan anggaran satu kegiatan ke kegiatan lain
yang kekurangan (langsung berlaku, total pagu tetap, riwayat
tercatat); Bendahara hanya melihat **notifikasi** pengalihan yang
kelihatan langsung di dashboard dan dari klik lonceng, tanpa tombol
aksi. Bendahara merekap rincian terpakai per Waka dan per kegiatan,
membuka rincian RAB pembentuk terpakai, dan mencetak PDF/Excel
mengikuti filter. Fitur ini membutuhkan skrip
`Logika_Anggaran_Kegiatan_MUTI-RAB.sql` (SQL 11) dijalankan sekali,
lalu tabel `pengalihan_anggaran` dan `notifikasi_bendahara`
diekspos di Data API (10 of 10), serta skrip
`Rincian_Alokasi_Langsung_Jumlah_MUTI-RAB.sql` (SQL 12) untuk kolom
`jumlah_anggaran` rincian alokasi; sebelum SQL 12 dijalankan,
penyimpanan rincian memakai cadangan kolom lama dan pesannya
menyebut hal itu dengan jujur.
**Rekap dan tambahan pagu:** dashboard Waka mempunyai tabel **Rekap
Anggaran Kegiatan** (anggaran awal, pengalihan/tambahan +/-, anggaran
sekarang, terpakai, sisa) yang baris kegiatannya bisa diklik membuka
rincian kebutuhannya. Sesudah pagu awal disetujui, Waka bisa **Tambah
Kegiatan Baru** dan **Ajukan Tambahan Anggaran** kegiatan yang sudah
ada sebagai tambahan pagu ke Kepala Sekolah (rincian langsung jumlah
anggaran, alasan wajib untuk tambahan kegiatan existing; edit langsung
hanya saat draft/revisi, tambahan yang diajukan bisa ditarik kembali
menjadi draft). Kepala Sekolah memeriksa detail tambahan saja di
Verifikasi Tambahan Pagu; sesudah disetujui kegiatan baru aktif atau
anggaran kegiatan bertambah, total pagu bertambah, angka rekap
berubah dari lama menjadi baru, dan Bendahara menerima notifikasi
tambahan yang disetujui. Fitur ini membutuhkan skrip
`Tambahan_Pagu_Kegiatan_MUTI-RAB.sql` (SQL 14) dijalankan sekali,
lalu tabel `pengajuan_tambahan_pagu` dan `rincian_tambahan_pagu`
diekspos di Data API (12 of 12) serta fungsi
`putuskan_tambahan_pagu` dan `tarik_tambahan_pagu` diekspos di
Exposed functions.
**Admin tersendiri mengelola pengguna** (revisi 22 Desember 2026,
membutuhkan `Peran_Admin_Terpisah_MUTI-RAB.sql` / SQL 23): Admin
menambah akun Bendahara, Waka, Staf/Guru, dan Kepala Sekolah (akun
Supabase Auth + profil dibuatkan sekalian dengan kata sandi awal
dari form), mengedit data pengguna termasuk mengganti username
(email login ikut berubah, kata sandi dan riwayat tetap),
mereset kata sandi, dan mengaktifkan/menonaktifkan akun lewat
tombol Aktifkan/Nonaktifkan di tiap baris selain Edit (akun
Admin sendiri tidak bisa dinonaktifkan); pengguna
nonaktif ditolak login. Akun Admin pertama dibuat pemilik sistem
di Supabase Authentication (`admin@muti-rab.local`) lalu profilnya
dimasukkan dengan contoh INSERT di akhir SQL 23; akun Admin baru
tidak bisa dibuat dari web. Sesudah Admin mengganti kata sandi
awal, token sesi disegarkan otomatis dan skrip
`Perbaikan_Sesi_Admin_MUTI-RAB.sql` (SQL 25) memastikan penanda
sesi tidak membuat Admin hanya melihat profilnya sendiri di
Kelola Pengguna. Bendahara tidak lagi mengelola
pengguna, hanya monitoring anggaran, notifikasi, rekap, dan cetak. **Riwayat cetak laporan** (per pengajuan dan rekap) tercatat di
tabel `laporan` setiap tombol Cetak dipakai, termasuk cetak oleh
Kepala Sekolah.

**Pagu terpakai.** Pendekatan yang dipakai adalah trigger database
(`Kebijakan_Verifikasi_MUTI-RAB.sql`): setiap kali status pengajuan
masuk ke Terverifikasi, `total_terpakai` pagu bidang + tahun anggaran
pengajuan itu bertambah sebesar total pengajuan; bila status keluar
dari Terverifikasi, berkurang sebesar itu juga. Hanya perubahan status
yang dihitung, jadi keputusan yang sama tidak pernah dobel hitung, dan
persetujuan yang membuat total terpakai melebihi pagu disetujui
ditolak database (halaman Verifikasi juga memeriksanya sebelum
menyimpan). Angka `total_terpakai` awal dari data awal pagu tetap
menjadi dasar hitungan, dan `sisa_pagu` adalah kolom terhitung
`jumlah_pagu - total_terpakai`. Bila database belum
terhubung, halaman otomatis memakai data contoh sebagai cadangan dan
memberi label jujur di halamannya.

## Isi Project

- Login gaya SIKULI dengan Username/NIP dan Kata Sandi, tanpa pilihan
  Role. Username dan kata sandi diperiksa sungguhan ke Supabase Auth
  (authentication), lalu role dibaca dari tabel pengguna dan menentukan
  dashboard tujuan serta hak aksesnya (authorization). Halaman peran
  dijaga route guard: sesi harus valid, profil aktif, dan role cocok
  dengan rute, selain itu diarahkan kembali ke halaman login.
- Kartu Notifikasi Terbaru di dashboard Bendahara, Waka, Staf/Guru, dan Kepala Sekolah hanya muncul
  bila ada notifikasi belum dibaca (maksimal 3, tombol Lihat Semua
  Notifikasi menuju halaman Notifikasi); bila semua sudah dibaca
  kartu hilang bersih dari dashboard dan arsipnya tetap di halaman
  Notifikasi.
- Bendahara: Dashboard (panel tiga kartu Anggaran Masuk/Sudah
  Terpakai/Sisa Anggaran satu tombol Lihat Rincian Anggaran menuju
  halaman Rincian Anggaran, kartu Pengajuan Terverifikasi diklik
  langsung membuka Monitoring RAB terfilter Terverifikasi; maksimal
  3 notifikasi terbaru belum dibaca),
  halaman Notifikasi terfilter per bidang/status dengan Lihat Rincian
  detail pagu dan Tandai Dibaca (lonceng berbadge menuju halaman itu),
  Rincian Anggaran (ringkasan total semua bidang, filter
  bidang/semester/jenis anggaran/kegiatan/tahun, tabel per
  kebutuhan dengan kolom Anggaran Awal, Tambahan/Alokasi Masuk,
  Pengalihan Keluar, Anggaran Sekarang, Terpakai, Sisa, dan
  persentase (nominal Terpakai merah bertanda minus, tombol
  Rincian membuka perubahan tiap kebutuhan), serta RAB pembentuk
  terpakai; halaman ini hanya tiga kartu Total Anggaran
  Masuk/Total Terpakai/Sisa Anggaran berikon warna-warni tanpa
  Lihat rincian per kartu dan tanpa kartu Pengajuan Terverifikasi)
  dengan cetak PDF/Excel mengikuti
  filter, Monitoring RAB (daftar RAB semua
  bidang, filter cari/status/bidang/tahun, Lihat Rincian detail
  RAB, Cetak per RAB, Cetak Semua RAB dan Export Excel mengikuti
  filter). Terpakai per kebutuhan dihitung dari
  kelompok item RAB terverifikasi yang cocok dengan nama
  kebutuhan; item yang tidak cocok dialokasikan proporsional
  terhadap sisa anggaran kebutuhan, dan totalnya sama persis
  dengan total terpakai kegiatannya. Hanya monitoring,
  rekap, dan cetak; tidak menetapkan pagu, tidak memverifikasi
  apa pun, dan tidak mengelola pengguna.
- Admin: Dashboard (Total Pengguna, Pengguna Aktif, panel Kelola
  Pengguna, catatan keamanan), Pengguna (tambah akun Bendahara,
  Waka, Staf/Guru, Kepala Sekolah; edit termasuk ganti username;
  reset kata sandi sementara wajib diganti saat login; aktif/
  nonaktif tanpa menghapus riwayat). Admin hanya mengelola akun:
  tidak menyusun pagu, tidak memverifikasi RAB, dan tidak mengubah
  anggaran.
- Waka: Dashboard (panel tiga kartu anggaran satu tombol Lihat
  Rincian Anggaran dan kartu Pengajuan Terverifikasi langsung ke
  Monitoring RAB bidangnya, sama seperti Bendahara; maksimal 3 notifikasi terbaru belum dibaca: RAB
  guru baru masuk dan keputusan pagu/tambahan; halaman Notifikasi
  terfilter status dengan Lihat Rincian detail RAB/pagu/tambahan)
  dengan tabel Rekap Anggaran Kegiatan yang barisnya
  bisa diklik membuka rincian beserta pembukuan pengalihan/tambahan
  di dalam rincian tiap kegiatan, Perencanaan Anggaran per kegiatan per
  semester (termasuk Tambah Kegiatan Baru dan Ajukan Tambahan
  Anggaran sesudah pagu disetujui), Verifikasi RAB (daftar pengajuan
  guru bidangnya beserta detail verifikasinya), Rincian Anggaran
  bidangnya sendiri dengan tabel per kebutuhan, Terpakai merah
  minus, dan tombol Rincian yang sama seperti Bendahara,
  Monitoring RAB bidangnya sendiri (filter bidang terkunci, Lihat
  Rincian detail RAB, Cetak per RAB, Cetak Semua RAB dan Export
  Excel mengikuti filter).
  Bidang
  mengikuti profil akun yang login; Waka menyusun
  kegiatan dan rincian, mengajukan pagu dan tambahan pagu, memilih
  kegiatan sumber saat menyetujui RAB guru, dan mengalihkan anggaran
  antar kegiatan bidangnya.
- Staf/Guru: Dashboard (tombol besar Tambah RAB Baru hijau polos
  langsung membuka form Buat Pengajuan RAB, dengan menu Pengajuan RAB
  berpenanda putih aktif di sidebar; maksimal 3 notifikasi terbaru belum dibaca:
  status RAB terverifikasi/revisi/ditolak beserta catatan Waka dan
  kegiatan sumber; halaman Notifikasi terfilter status), Pengajuan
  RAB (RAB saya), Buat Pengajuan RAB, Laporan (kartu Jumlah
  Pengajuan dan Total Biaya Terverifikasi, tanpa Total Sisa Pagu;
  dashboard menampilkan Bidang Tujuan Pengajuan lima bidang dengan
  status Bisa Diajukan/Belum Disetujui Kepala Sekolah tanpa nominal;
  guru tidak melihat nominal pagu maupun sisa pagu Waka di dashboard,
  form, maupun laporan).
  Form RAB menghitung subtotal dan total otomatis, dengan peringatan bila total
  melebihi pagu yang disetujui Kepala Sekolah atau melebihi sisa pagu.
- Kepala Sekolah: Dashboard (panel tiga kartu anggaran satu tombol
  Lihat Rincian Anggaran dan kartu Pengajuan Terverifikasi langsung
  ke Monitoring RAB semua bidang, sama seperti Bendahara; maksimal
  3 notifikasi terbaru belum
  dibaca: pagu dan tambahan pagu menunggu verifikasi; halaman
  Notifikasi terfilter status dengan Lihat Rincian), Verifikasi Pagu
  (ikon perisai centang; pagu awal dan Verifikasi Tambahan Pagu
  terpisah), Rincian Anggaran (ikon dompet)
  (sebelumnya Monitoring RAB; ringkasan total semua bidang, tabel
  per kebutuhan dengan kolom alokasi, Terpakai merah minus, dan
  tombol Rincian yang sama seperti Bendahara, dan daftar
  pengajuan RAB Lihat/Cetak),
  Notifikasi, Monitoring RAB semua bidang (Lihat Rincian detail
  RAB, Cetak per RAB, Cetak Semua RAB dan Export Excel mengikuti
  filter). Menyetujui
  atau meminta revisi pagu dan tambahan pagu semua bidang, melihat
  semua anggaran, serta mencetak dan mengekspor laporan.

## Syarat

1. **Node.js versi LTS** — unduh di https://nodejs.org lalu install seperti biasa.
2. **VS Code** — unduh di https://code.visualstudio.com (untuk membuka dan mengedit kode).
3. Koneksi internet saat pertama kali `npm install` (mengunduh paket).

Cek Node.js sudah terinstall: buka terminal, ketik `node -v` lalu Enter.
Kalau muncul nomor versi, misalnya `v22.x.x`, berarti sudah siap.

## Cara Menjalankan (Langkah demi Langkah)

1. Ekstrak file `MUTI-RAB_Frontend.zip`. Hasilnya folder `muti-rab-frontend`.
2. Buka folder itu di VS Code: menu **File → Open Folder**, pilih `muti-rab-frontend`.
3. Buka terminal di VS Code: menu **Terminal → New Terminal**.
   Pastikan terminal berada di dalam folder `muti-rab-frontend`.
4. Install paket (hanya pertama kali, tunggu sampai selesai):

   ```bash
   npm install
   ```

5. Buat file bernama `.env.local` di folder `muti-rab-frontend` (sejajar
   `package.json`), lalu isi baris-baris ini:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://odgqrolkuclhkpfvxtoi.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_tAyosu2zbGvkdrGV0fQApA_XlaCUrss
   SUPABASE_SERVICE_ROLE_KEY=
   ```

   Dua baris pertama adalah alamat project dan publishable key, aman
   dipakai di browser karena akses data dijaga RLS. Baris ketiga diisi
   **secret key** yang disalin sendiri oleh pemilik sistem dari
   dashboard Supabase: buka project `muti-rab`, klik **Project
   Settings** (roda gigi), klik **API Keys**, salin **secret key**
   (kunci rahasia, bukan publishable key), lalu tempel sesudah tanda
   `=` pada baris `SUPABASE_SERVICE_ROLE_KEY=` di `.env.local`.
   Secret key hanya dipakai API route server-side Kelola Pengguna
   untuk membuat akun dan reset kata sandi, dan karena namanya tanpa
   awalan `NEXT_PUBLIC_`, kunci itu tidak pernah terkirim ke browser.
   **Jangan pernah membagikan secret key atau kata sandi database ke
   siapa pun, termasuk lewat chat**, jangan menaruhnya di file lain,
   dan jangan memasukkan `.env.local` ke ZIP atau Git (file itu sudah
   diabaikan `.gitignore`). Bila baris secret key masih kosong, sistem
   tetap jalan, hanya tambah pengguna baru dan reset kata sandi yang
   menampilkan pesan langkah memasangnya. Setelah mengubah `.env.local`,
   mulai ulang `npm run dev`.

6. Jalankan website:

   ```bash
   npm run dev
   ```

7. Buka browser, kunjungi **http://localhost:3000**
8. Di halaman login, isi **Username/NIP** dan **Kata Sandi** akunmu, pilih
   **Role** yang sesuai dengan akun itu, lalu klik tombol **Masuk**.
   Username akun awal ada di tabel "Akun Awal" di bawah; kata sandinya
   ditentukan oleh pemilik akun saat akun dibuat di Supabase.
   Syaratnya di sisi Supabase: skrip `Data_Pengguna_Awal_MUTI-RAB.sql`
   sudah dijalankan di SQL Editor dan tabel `pengguna` sudah diekspos di
   Data API (2 of 6). Bila belum, login menampilkan pesan bahwa profil
   pengguna belum terhubung. Untuk pengajuan tersimpan, jalankan juga
   skrip `Kebijakan_Pengajuan_MUTI-RAB.sql` di SQL Editor, lalu ekspos
   tabel `pengajuan_rab` dan `detail_rab` di Data API (menjadi 4 of 6).
   Untuk verifikasi tersimpan, jalankan juga skrip
   `Kebijakan_Verifikasi_MUTI-RAB.sql`, lalu ekspos tabel `verifikasi`
   di Data API (menjadi 5 of 6). Untuk penyelesaian sistem (Kelola
   Pengguna asli, riwayat cetak), jalankan juga
   skrip `Kebijakan_Penyelesaian_MUTI-RAB.sql`, lalu ekspos tabel
   `laporan` di Data API (menjadi 6 of 6, semua tabel terbuka), dan
   isi baris `SUPABASE_SERVICE_ROLE_KEY` di `.env.local` seperti
   langkah 5 di atas. Untuk revisi peran pagu (alokasi Waka,
   verifikasi pagu Kepala Sekolah), jalankan juga skrip
   `Revisi_Peran_Pagu_MUTI-RAB.sql` (SQL 08), lalu ekspos tabel
   `detail_alokasi_pagu` di Data API (menjadi 7 of 7). Untuk alokasi
   per kegiatan, jalankan juga `Alokasi_Per_Kegiatan_MUTI-RAB.sql`
   (SQL 09), lalu ekspos tabel `kegiatan_alokasi_pagu` di Data API
   (menjadi 8 of 8); pagu dikosongkan menjadi Rp 0 draft pada jalan
   pertama SQL 09. Untuk logika anggaran kegiatan per semester,
   kegiatan sumber RAB, pengalihan antar kegiatan, dan notifikasi
   Bendahara, jalankan juga `Logika_Anggaran_Kegiatan_MUTI-RAB.sql`
   (SQL 11), lalu ekspos tabel `pengalihan_anggaran` dan
   `notifikasi_bendahara` di Data API (menjadi 10 of 10). Untuk
   rincian alokasi langsung jumlah anggaran tanpa volume, jalankan
   juga `Rincian_Alokasi_Langsung_Jumlah_MUTI-RAB.sql` (SQL 12);
   tidak ada tabel baru yang perlu diekspos. Untuk rekap kegiatan
   dashboard Waka, tambah kegiatan baru, dan tambahan anggaran
   kegiatan sesudah pagu disetujui, jalankan juga
   `Tambahan_Pagu_Kegiatan_MUTI-RAB.sql` (SQL 14), lalu ekspos tabel
   `pengajuan_tambahan_pagu` dan `rincian_tambahan_pagu` di Data API
   (menjadi 12 of 12) serta fungsi `putuskan_tambahan_pagu` dan
   `tarik_tambahan_pagu` di Exposed functions. Terakhir jalankan
   `Format_Uang_Notifikasi_MUTI-RAB.sql` (SQL 15) supaya format uang
   notifikasi Bendahara memakai pemisah ribuan titik Indonesia
   (Rp 1.500.000) dan pesan lama ikut dinormalisasi; tidak ada tabel
   baru yang perlu diekspos. Terakhir jalankan
   `Notifikasi_Pagu_Disetujui_MUTI-RAB.sql` (SQL 16) supaya Bendahara
   menerima notifikasi saat pagu awal/semester baru tiap bidang
   disetujui Kepala Sekolah; tidak ada tabel baru yang perlu
   diekspos. Terakhir jalankan
   `Notifikasi_Per_Role_MUTI-RAB.sql` (SQL 17) supaya Waka, Staf/Guru,
   dan Kepala Sekolah juga menerima notifikasi sesuai role-nya
   (tabel umum `notifikasi`, notifikasi Bendahara lama disalin dan
   tetap kompatibel), lalu ekspos tabel `notifikasi` di Data API
   (menjadi 13 of 13). Terakhir jalankan
   `Tambahan_Rincian_Gabung_Satu_Baris_MUTI-RAB.sql` (SQL 18) supaya
   tambahan anggaran kegiatan yang sudah ada, bila nama rinciannya
   sama dengan rincian kegiatan (misalnya Transportasi), digabung
   ke baris rincian itu (satu baris, jumlahnya bertambah) dan
   pembukuannya tampil di rincian rekap dashboard Waka secara
   kronologis per rincian (sebelum tambahan + tambahan disetujui =
   sesudah tambahan, lalu pengalihan masuk/keluar sesudahnya
   mengurangi/menambah saldo rincian itu); nama kebutuhan baru
   menjadi baris rincian baru. Tidak ada tabel baru yang perlu
   diekspos.
   Terakhir jalankan `Pengalihan_Ke_Rincian_Tujuan_MUTI-RAB.sql`
   (SQL 19) supaya pengalihan antar kegiatan sampai ke rincian
   asal/tujuan: Waka memilih rincian asal (maks. sisa rincian),
   rincian tujuan yang sudah ada digabung bertambah atau buat
   rincian baru, total pagu tetap, pembukuan kedua sisi, dan
   notifikasi Bendahara berisi rincian asal dan tujuan. Periksa
   Exposed functions sesudahnya, `alihkan_anggaran_kegiatan` tetap
   menyala; tidak ada tabel baru yang perlu diekspos.
9. Untuk berhenti, kembali ke terminal lalu tekan **Ctrl + C**.

## Akun Awal (Login Sungguhan)

Akun awal dibuat di Supabase Auth dengan email internal
`<username>@muti-rab.local`; di halaman login cukup ketik username-nya.
Kata sandi tiap akun ditentukan oleh pemilik akun dan tidak ditulis di
project ini.

| Username | Role di database | Nama di profil | Keterangan |
|---|---|---|---|
| `admin` | Admin | Admin MUTI-RAB | Kelola pengguna, reset kata sandi sementara, aktif/nonaktif |
| `bendahara` | Bendahara | Isdarita, S.M. | Monitoring, notifikasi pengalihan dan tambahan pagu, rekap terpakai per kegiatan, cetak PDF/Excel |
| `waka.humas` | Waka | Waka Humas | Rekap dan alokasi kegiatan per semester bidang Humas, tambah kegiatan/tambahan anggaran, pilih kegiatan sumber saat menyetujui RAB, alihkan anggaran antar kegiatan |
| `guru` | Staf/Guru | Guru Contoh | Buat RAB, hitung otomatis, validasi pagu |
| `kepala.sekolah` | Kepala Sekolah | Muswardi, M.T. | Verifikasi pagu dan tambahan pagu semua bidang, lihat dan cetak laporan |

Nama Waka Humas dan Guru masih nama contoh untuk pengujian, diganti saat
data asli sekolah tersedia. Setelah masuk, header menampilkan nama dan
peran dari profil akun yang login; tombol **Keluar** menutup sesi Supabase
dan kembali ke halaman login.

## Struktur Folder

```text
muti-rab-frontend/
├── app/                  Halaman website (App Router Next.js)
│   ├── page.tsx          Halaman login
│   ├── bendahara/        Dashboard, pagu, pengguna, laporan
│   ├── waka/             Dashboard, pagu, anggaran, verifikasi, laporan
│   ├── staf/             Dashboard, anggaran, buat pengajuan, laporan
│   └── kepala-sekolah/   Dashboard, pagu, anggaran, laporan
├── components/           Komponen bersama (sidebar, header, kartu, tabel, badge)
├── lib/                  Tipe TypeScript, data dummy, format rupiah, validasi,
│                         klien Supabase, data pagu, dan login (auth)
├── public/               Logo sekolah
└── README.md             Panduan ini
```

## Teknologi

- Next.js (App Router) + React
- TypeScript di seluruh kode
- Tailwind CSS
- Font Plus Jakarta Sans

## Troubleshooting

- **`npm` tidak dikenali / "npm is not recognized"**
  Node.js belum terinstall atau terminal belum dibuka ulang. Install Node.js LTS
  dari https://nodejs.org, tutup terminal, buka terminal baru, cek `node -v`.
- **Port 3000 sudah dipakai ("Port 3000 is in use")**
  Website lain sedang jalan di port itu. Hentikan dengan Ctrl + C di terminalnya,
  atau jalankan di port lain: `npm run dev -- -p 3001`, lalu buka
  http://localhost:3001
- **`npm install` lama atau gagal di tengah**
  Periksa koneksi internet, lalu ulangi `npm install`. Jangan tutup terminal
  sebelum selesai.
- **Halaman kosong / error setelah mengubah kode**
  Baca pesan error di terminal, biasanya menyebut nama file dan nomor barisnya.
  Perbaiki, simpan, halaman akan memuat ulang sendiri.
- **Login: "Username atau kata sandi salah"**
  Periksa username (mis. `bendahara`, `waka.humas`, `guru`,
  `kepala.sekolah`) dan kata sandi akun itu. Role tidak dipilih di form;
  role akun dibaca dari tabel pengguna di database.
- **Pengajuan belum bisa disimpan / daftar masih data contoh**
  Jalankan skrip `Kebijakan_Pengajuan_MUTI-RAB.sql` di SQL Editor
  Supabase dan pastikan tabel `pengajuan_rab` serta `detail_rab` sudah
  diekspos di Data API (4 of 6).
- **Audit lima peran / guru tidak boleh membaca nominal pagu**
  Jalankan seluruh `Perbaikan_Audit_Lima_Peran_MUTI-RAB.sql`
  (SQL 26) sesudah SQL 25, lalu pull frontend terbaru dan mulai
  ulang server. SQL 26 menambah tabel audit `audit_anggaran`
  (Data API menjadi 17 tables) dan fungsi baca terbatas
  `ambil_pagu_saya`, `ambil_pejabat_tanda_tangan`,
  `ambil_kegiatan_sumber_saya`, serta `sesi_saya_sah`; fungsi
  `tandai_sandi_diganti` tidak lagi bisa dipanggil klien. Ganti
  kata sandi lewat API server, sesi lama dicabut, dan pengguna
  masuk lagi dengan kata sandi baru. Admin tetap pihak tepercaya
  penuh karena menentukan kata sandi awal/reset sementara.
- **Keluar sendiri saat pindah tab (401)** Jalankan seluruh
  `Perbaikan_Sesi_Pindah_Tab_MUTI-RAB.sql` (SQL 27) sesudah SQL 26,
  lalu pull frontend terbaru dan mulai ulang server. SQL 27
  mengakui sesi sah yang dibuat sesaat sebelum penanda
  `sesi_berlaku_sejak` (mis. sesi Admin yang mengganti kata sandi
  awal) selama tokennya masih berlaku dan sesinya belum dicabut;
  sesi yang sudah dicabut tetap ditolak. Frontend menyegarkan
  token terkoordinasi antar-tab dan gangguan sesaat saat fokus
  tidak lagi mengeluarkan pengguna.
- **Sudah login malah 401** Jalankan seluruh
  `Perbaikan_Login_Sesi_MUTI-RAB.sql` (SQL 28) sesudah SQL 27,
  lalu pull frontend terbaru, mulai ulang server, dan masuk lagi.
  SQL 28 menormalkan penanda sesi masa depan dan memberi toleransi
  selisih jam; frontend tidak lagi menyiarkan pembersihan sesi tab
  lama ke login baru di tab lain.
- **Login benar tetap "sesi ditolak database"** Jalankan seluruh
  `Perbaikan_Sesi_Saya_Sah_MUTI-RAB.sql` (SQL 29) sesudah SQL 28,
  lalu masuk lagi (pull frontend tidak wajib untuk perbaikan ini).
  Penyebabnya definisi lama `sesi_saya_sah()` memakai
  `profil_saat_ini() is not null` pada tipe baris gabungan, yang
  di PostgreSQL hanya true bila semua kolom terisi; profil dengan
  kolom kosong (mis. bidang Admin) selalu false. SQL 29 memeriksa
  `(profil_saat_ini()).id_pengguna is not null`.
- **Dashboard angka strip, pagu kosong, nama pengaju/kegiatan
  sumber belum terbaca** Jalankan seluruh
  `Perbaikan_RPC_Baca_MUTI-RAB.sql` (SQL 30) sesudah SQL 29,
  lalu muat ulang dashboard (pull frontend tidak wajib untuk
  perbaikan ini). Penyebabnya empat fungsi baca SQL 26
  (`ambil_pagu_saya`, `ambil_pejabat_tanda_tangan`,
  `ambil_kegiatan_sumber_saya`, `ambil_nama_pengaju`) ditulis
  PL/pgSQL `RETURN QUERY` dengan kolom hasil `text`, sedangkan
  kolom tabel asalnya `varchar`; PostgreSQL menolaknya dengan
  "structure of query does not match function result type",
  jadi setiap panggilan RPC itu selalu error. SQL 30 memberi
  cast eksplisit `::text` pada semua kolom hasil.
- **Kartu status Monitoring RAB** Halaman Monitoring RAB
  Bendahara, Waka, dan Kepala Sekolah menampilkan kartu Semua
  Status, Diajukan, Terverifikasi, Revisi, Ditolak, dan Ditarik
  Pengaju. Klik kartu untuk memfilter daftar RAB menurut status
  itu; jumlah kartu mengikuti filter bidang, tahun, periode,
  dan pencarian yang sedang aktif.
- **Form Guru menampilkan Pagu Rp 0, terpakai Rp 0, sisa Rp 0**
  Pull frontend terbaru dan mulai ulang server. Nominal pagu,
  terpakai, dan sisa bidang tujuan memang tidak dikirim ke Guru,
  jadi form Buat Pengajuan RAB sekarang hanya menampilkan status
  bidang tujuan dan total pengajuan Guru sendiri. Batas pagu dan
  sisa pagu tetap divalidasi internal oleh database saat
  pengajuan disimpan/diajukan.
- **Pindah tab lalu Cetak terkunci "data masih dimuat"** Pull
  frontend terbaru dan mulai ulang server. Refresh latar saat
  kembali ke tab Monitoring RAB mempertahankan data pengajuan,
  pejabat, dan pagu lama, jadi tombol Cetak tidak terkunci lagi
  selama data baru dimuat di latar.
- **Tombol Cetak per RAB tidak bisa diklik** Pull frontend
  terbaru dan mulai ulang server. NBM Waka/pengaju yang belum
  diisi tidak lagi mengunci tombol Cetak; dokumen tetap dicetak
  dengan NBM "-" pada tanda tangan tersebut. Nama pejabat,
  nama pengaju, dan kegiatan sumber RAB Terverifikasi tetap
  wajib terbaca.
- **Sesudah SQL 20 daftar Pengajuan RAB belum bisa dibaca**
  Jalankan skrip `Perbaikan_Baca_Pengajuan_MUTI-RAB.sql` (SQL 21)
  sesudah SQL 20, lalu ekspos fungsi `ambil_nama_pengaju` di Data API
  (tabel tetap 16 of 16, fungsi menjadi 17 of 48). SQL 21 memperbaiki
  policy baca `detail_rab` dan `verifikasi` tanpa membuka kembali
  fungsi visibilitas pengajuan untuk dipanggil langsung.
- **Keputusan verifikasi belum bisa disimpan**
  Jalankan skrip `Kebijakan_Verifikasi_MUTI-RAB.sql` di SQL Editor
  Supabase dan pastikan tabel `verifikasi` sudah diekspos di Data API
  (5 of 6). Keputusan Revisi dan Tolak wajib disertai catatan.
- **Alokasi / verifikasi pagu belum bisa disimpan**
  Jalankan skrip `Revisi_Peran_Pagu_MUTI-RAB.sql` (SQL 08) dan
  `Alokasi_Per_Kegiatan_MUTI-RAB.sql` (SQL 09) di SQL Editor Supabase,
  ekspos tabel `detail_alokasi_pagu` (7 of 7) dan
  `kegiatan_alokasi_pagu` (8 of 8) di Data API. Alokasi per kegiatan
  hanya bisa disusun Waka bidangnya saat pagu draft/revisi; pagu
  disetujui terkunci sampai Kepala Sekolah meminta revisi, tiap
  kegiatan wajib bernama dan berisi minimal satu rincian
  (nama kebutuhan + jumlah anggaran) sebelum diajukan, total
  alokasi tidak bisa di bawah total terpakai riwayat, dan skrip
  `Rincian_Alokasi_Langsung_Jumlah_MUTI-RAB.sql` (SQL 12) sudah
  dijalankan untuk kolom `jumlah_anggaran`.
- **Pengguna belum bisa disimpan**
  Jalankan skrip `Kebijakan_Penyelesaian_MUTI-RAB.sql` di SQL Editor
  Supabase, ekspos tabel `laporan` di Data API (6 of 6), dan pastikan
  masuk sebagai Admin dan SQL 23 sudah dijalankan.
- **Tambah pengguna / reset kata sandi: "kunci server belum dipasang"**
  Baris `SUPABASE_SERVICE_ROLE_KEY` di `.env.local` masih kosong.
  Salin secret key dari dashboard Supabase (Project Settings > API
  Keys) ke baris itu sendiri, jangan dibagikan ke siapa pun, lalu
  mulai ulang `npm run dev` (Ctrl + C, lalu `npm run dev` lagi).
- **Login: "profil pengguna belum terhubung"**
  Kata sandi sudah benar, tetapi profil di tabel `pengguna` belum terbaca.
  Jalankan skrip `Data_Pengguna_Awal_MUTI-RAB.sql` di SQL Editor Supabase
  dan pastikan tabel `pengguna` sudah diekspos di Data API (2 of 6).
- **Logo tidak muncul**
  Pastikan file `public/logo-sekolah.png` tidak terhapus atau terganti nama.

## Tahap Berikutnya

Alur inti sistem sudah selesai: login lima peran, pagu, pengajuan,
verifikasi, Kelola Pengguna, dan riwayat cetak semuanya tersimpan di
database. Berikutnya tinggal pengujian menyeluruh lima peran,
pengambilan screenshot implementasi untuk laporan KP, dan penyerahan
kepemilikan project Supabase ke akun resmi sekolah setelah KP selesai
(sekalian mengganti secret key-nya).
