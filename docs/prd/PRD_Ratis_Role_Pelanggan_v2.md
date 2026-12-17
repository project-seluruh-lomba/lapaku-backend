# PRD Ratis: Role Pelanggan (v2.3)

Tim Ratis | Techcomfest 2027, Web Application Competition | Sub-Tema 2 (SDG 8)

## 1. Ringkasan

Pelanggan adalah pengguna Ratis yang menelusuri toko UMKM, memilih produk, memesan, dan mengikuti status pesanannya. Website Ratis terbuka untuk seluruh pengguna: **pengunjung tanpa akun dapat melihat-lihat** storefront, toko, produk, rating, dan ulasan produk—tanpa login atau registrasi—dan boleh menyimpan produk di keranjang lokal perangkatnya. Untuk **menyelesaikan transaksi** (checkout, chat dengan pemilik, dan menulis ulasan) pelanggan **wajib login atau registrasi terlebih dahulu**, baik memakai email/password maupun **login via Google**; akun Google yang nomor HP-nya belum terverifikasi wajib melengkapi **verifikasi nomor HP (OTP)** sebelum bertransaksi. Pelanggan **tidak** mengelola toko, produk, stok, keuangan, atau staf, dan tidak perlu diverifikasi admin. Kombinasi bayar dikunci: **tunai hanya untuk ambil di toko**, sedangkan **antar wajib bayar di muka** (transfer manual atau online); pembayaran online memakai **Midtrans** (QRIS dan Virtual Account bank) pada akun sandbox individu tim sebagai uji coba integrasi di role pelanggan, dan pesanan online yang belum dibayar dalam 24 jam otomatis dibatalkan dengan stok dikembalikan. Ratis mencatat data pesanan, status pesanan, dan status pembayarannya.

PRD ini menetapkan kebutuhan role pelanggan dari penjelajahan publik sampai pesanan selesai atau dibatalkan, termasuk spesifikasi halaman UI. Kelola toko tetap wewenang pemilik UMKM, verifikasi platform tetap wewenang admin, dan operasional pesanan tetap wewenang pemilik/staf. PRD ini adalah dokumen spesifikasi; rincian implementasi UI dan flowchart role pelanggan dapat dibuat sebagai dokumen terpisah.

### 1.1 Latar belakang

Banyak UMKM masih menerima pesanan lewat chat, dan pelanggan kesulitan membandingkan produk, memantau status pesanan, dan mengetahui riwayat pembeliannya. Ratis memberi setiap UMKM etalase online, sementara pelanggan mendapat satu pengalaman belanja yang konsisten di seluruh toko: cari produk, pesan, bayar (langsung di toko/transfer manual, atau online via Midtrans), dan pantau pesanan dari satu tempat. Karena pembayaran manual terjadi di luar sistem dan pembayaran online ditangani gateway pihak ketiga, kejujuran data penting: pelanggan harus melihat total yang benar, stok yang akurat, status pesanan yang sesuai kenyataan, dan status pembayaran yang cocok dengan catatan gateway.

### 1.2 Posisi pelanggan di ekosistem Ratis

| Role | Hubungan dengan pelanggan |
| --- | --- |
| Admin | Menjaga platform; hanya melihat nama pelanggan pada monitoring pesanan, tidak mengubah pesanan pelanggan, dan dapat **menyembunyikan ulasan yang melanggar** (mis. berisi kontak pribadi atau kata kasar). Pelanggan tidak berhubungan langsung dengan admin. |
| Pemilik UMKM | Menerima pesanan pelanggan, memprosesnya, melihat kontak pelanggan hanya untuk pesanan di tokonya, menghubungi pelanggan bila perlu, chat dengan pelanggan yang sudah login, serta membaca ulasan produk tokonya (tidak dapat mengubah atau menghapus ulasan pelanggan). |
| Staf/kasir | Memproses pesanan pelanggan, dapat membatalkan dengan alasan, melihat kontak pelanggan hanya untuk pesanan tokonya, dan hanya membaca ulasan produk tokonya. |
| Pelanggan | Dapat menelusuri toko `aktif`, produk, rating, dan ulasan tanpa login serta menyimpan keranjang lokal; wajib login/register (email/password atau Google, lalu verifikasi HP bila via Google) untuk checkout, chat, dan menulis ulasan; membatalkan pesanan sendiri selagi `pending`; mengonfirmasi "Pesanan diterima" khusus `antar`; dan melihat riwayat pesanannya sendiri. |

Satu akun pelanggan hanya melihat dan mengelola datanya sendiri. Akun pelanggan tidak dapat dibuat melalui panel admin, panel pemilik, atau panel staf; akun tersebut lahir dari registrasi publik pelanggan (email/password) atau dari login via Google pertama kali. Pengunjung tanpa akun tidak memiliki data pribadi dan hanya dapat membaca halaman publik.

### 1.3 Kondisi implementasi saat ini

Bagian ini mencatat kenyataan kode per Desember 2026. Backend tahap B1 sampai B7 (bagian 15.1) sudah selesai dan dipakai halaman pelanggan; tahap B8 (pembayaran online Midtrans sandbox, termasuk kunci kombinasi bayar, expiry 24 jam, tombol Tandai Dibayar di panel toko, dan konfirmasi diterima pembeli), B9 (moderasi chat AI), B10 (login via Google + verifikasi nomor HP OTP), dan B11 (rating, ulasan produk, moderasi AI ulasan, dan media Cloudinary) adalah **target revisi 2.2–2.3** yang belum dikerjakan.

- **Frontend pelanggan sudah tersedia** (storefront `/`, `/masuk`, `/daftar`, toko, produk, keranjang, checkout, konfirmasi, pesanan, notifikasi, profil, dan chat `/pelanggan/chat`) dan sudah tersambung ke endpoint pelanggan, kecuali UI alamat tersimpan (P13), tombol pesan ulang (P14), tombol login via Google (P19), dan UI rating/ulasan (P18) yang belum dibuat. Halaman publik (storefront, toko, produk) sudah dapat dibuka tanpa login.
- Backend menyediakan storefront publik `GET /public/shops` (termasuk filter `category`), `GET /public/shops/:slug`, `GET /public/shops/:slug/products/:id`, `GET /public/products`, `GET /public/categories`, dan `POST /orders` untuk role `CUSTOMER`.
- **Login dan registrasi pelanggan sudah tersedia:** `POST /auth/register-customer` dan `POST /auth/login` (role `CUSTOMER`, respons memuat `phone`). `GET /auth/me` mengembalikan `createdAt` untuk halaman profil.
- **`CreateOrderDto` lengkap:** `fulfillment`, `address` (wajib 10–300 karakter saat `antar`), `note` (maksimal 300 karakter), dan `paymentMethod` (`Tunai`/`Transfer Bank`); `paymentStatus` tidak diterima dari klien dan selalu diisi `belum` oleh server untuk pembayaran manual saat ini (nilai `menunggu` untuk online adalah target P16).
- **Pesanan pelanggan sudah diekspos:** `GET /orders/me`, `GET /orders/me/:id`, `PATCH /orders/me/:id/cancel`, dan `POST /orders/me/:id/reorder`.
- **Notifikasi pelanggan sudah tersedia:** `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`; notifikasi dibuat saat pesanan dibuat/dibatalkan dan saat toko mengubah status pesanan.
- **Profil dan alamat tersimpan:** `PATCH /auth/me`, `PATCH /auth/me/password`, serta CRUD `GET/POST /me/addresses` dan `PATCH/DELETE /me/addresses/:id` dengan model `CustomerAddress`.
- **Cakupan order publik:** toko harus `aktif`, produk `isActive`, stok diperiksa dalam transaksi, sejalan dengan PRD pemilik dan staf.
- **Belum dikerjakan (target revisi 2.2–2.3):** pembayaran online Midtrans sandbox akun individu beserta expiry 24 jam otomatis dan tombol Tandai Dibayar manual (P16/B8), moderasi chat AI dengan bubble gagal kirim (P17/B9), rating dan ulasan produk beserta moderasi AI, laporkan ulasan, dan media Cloudinary (P18/B11), login via Google (P19/B10), verifikasi nomor HP OTP pasca-Google (P19/B10), serta konfirmasi "Pesanan diterima" oleh pembeli untuk `antar` (P8/B8).

## 2. Tujuan dan metrik keberhasilan

Setiap tujuan pelanggan punya ukuran yang dapat dicek saat pengujian dan saat juri mencoba aplikasi.

| Tujuan | Metrik | Target | Cara mengukur |
| --- | --- | --- | --- |
| Onboarding cepat | Waktu dari membuka halaman registrasi sampai pesanan pertama dibuat | Kurang dari 3 menit | Uji manual dengan akun baru |
| Akses tamu benar | Halaman publik (`/`, `/toko/:slug`, detail produk, rating, ulasan, dan keranjang lokal) terbuka tanpa login; checkout/chat/ulasan sebagai tamu dialihkan ke login | 100% | Uji manual tanpa token + uji endpoint tanpa token |
| Login via Google + verifikasi HP (target 2.3) | Pengguna Google baru/lama berhasil masuk tanpa duplikat; akun Google tanpa HP terverifikasi diarahkan melengkapi HP+OTP sebelum transaksi dan berhasil setelah OTP benar | 100% | Uji akun uji Google, OTP sandbox, dan database |
| Pembayaran kedaluwarsa 24 jam (target 2.3) | Pesanan online yang belum dibayar setelah 24 jam otomatis `dibatalkan`, stok kembali tepat satu kali, transaksi Midtrans di-expire | 100% | Uji manipulasi waktu/sandbox + query database |
| Rating akurat | `ratingAvg` dan `ratingCount` produk sama dengan hasil hitung ulang dari ulasan berstatus `published` | 100% | Bandingkan dengan query database |
| Media ulasan aman | Media selain gambar/video (dokumen, arsip, executable, file lain), video melebihi 50 MB/60 detik atau lebih dari 2 video, dan media melebihi batas jumlah | 100% ditolak | Uji unggah berkas terlarang dan berkas berlebih |
| Moderasi AI ulasan & chat (target 2.3) | Teks berisi kontak pribadi/kata kasar pada ulasan tidak tayang dan penulis mendapat peringatan kuning; pada chat pesan gagal terkirim (bubble gagal + ikon seru merah + kotak kuning) dan tidak sampai ke penerima | 100% pada pola uji | Uji akun uji dengan pola nomor WA, ejaan tersamar, dan kata kasar |
| Menemukan produk | Waktu mencari toko lalu menemukan dan membuka detail produk di halaman toko | Kurang dari 30 detik | Uji manual dengan data seeding |
| Pesanan tidak gagal diam-diam | Kecocokan total, item, dan stok sebelum/sesudah checkout | 100% | Bandingkan dengan query database |
| Stok akurat | Stok tidak pernah negatif; pembatalan mengembalikan stok tepat satu kali | 100% | Uji alur pesanan + pembatalan |
| Status pesanan jelas | Waktu pelanggan memahami status pesanannya | Kurang dari 10 detik di halaman detail | Uji manual |
| Data terisolasi | Pelanggan membuka data pesanan pelanggan lain dengan mengubah ID di URL atau token lain | 0 kejadian | Uji endpoint dengan dua akun pelanggan |
| Notifikasi cepat | Waktu notifikasi perubahan status muncul saat aplikasi terbuka | Kurang dari 30 detik | Uji manual |
| Nyaman di ponsel | Semua aksi Must dapat dilakukan pada layar 390 px | Lulus | Uji manual browser mobile |
| Kecepatan | Waktu muat halaman toko dan riwayat pesanan saat backend aktif | Kurang dari 3 detik | Tab Network di browser |
| Pembayaran online aman (target 2.2) | Kecocokan status pembayaran Midtrans dengan `paymentStatus` pesanan dan nominal untuk QRIS dan VA bank | 100% | Uji sandbox Midtrans + kirim webhook duplikat |
| Chat aman (target 2.2) | Tamu tidak dapat membuka/mengirim chat; pesan berisi kontak pribadi, kata kasar, atau lampiran gambar/video diblokir | 100% | Uji tanpa token, pola nomor, kata kasar, dan field lampiran |

## 3. Pengguna dan hak akses

### 3.1 Persona

**Nama:** Budi Santoso. **Latar:** pembeli ritel biasa, sering belanja kecil di UMKM sekitar rumah, terbiasa berbelanja lewat chat dan media sosial, ingin tahu barang apa yang tersedia sebelum datang ke toko. **Perangkat:** ponsel sebagai perangkat utama, sesekali laptop. **Kebutuhan:** cari produk dengan cepat, tahu harga dan stok, pesan tanpa ribet, tahu ke mana harus mengantar atau mengambil barang, bayar langsung ke toko tanpa pusing sistem pembayaran, dan lihat status pesanan. **Frustrasi yang dihindari:** form panjang, harga tidak jelas, stok tidak akurat, pesanan hilang tanpa kabar, dan harus menghubungi penjual untuk tahu status.

Akun pelanggan dibuat melalui registrasi publik (email/password) atau login via Google pertama kali. Website terbuka untuk semua orang: menelusuri toko, mencari produk, melihat kategori, rating, ulasan produk, dan menyimpan produk di keranjang lokal **tidak butuh login**. Login wajib untuk menyelesaikan transaksi: checkout, membuat pesanan, membatalkan pesanan, melihat riwayat pesanan, menerima notifikasi, membuka chat, dan menulis ulasan. Akun hasil Google yang nomor HP-nya belum terverifikasi diarahkan melengkapi verifikasi HP (OTP) setelah login sebelum menyelesaikan transaksi.

### 3.2 Skenario penggunaan

1. **Menelusuri tanpa akun:** Budi membuka storefront, mencari "kopi", melihat toko aktif, membuka halaman toko dan detail produk, melihat rating dan ulasan, dan dapat menyimpan produk ke keranjang lokal tanpa login. Saat checkout, menekan "Chat", atau "Tulis ulasan", Budi diarahkan ke login terlebih dahulu.
2. **Mendaftar/masuk:** Budi membuat akun pelanggan dengan nama, email, nomor HP, dan password — atau memakai tombol **Masuk dengan Google** — lalu langsung masuk dan kembali ke halaman yang sebelumnya hendak dibuka (`next`). Bila masuk via Google dan nomor HP belum ada/terverifikasi, Budi diarahkan melengkapi verifikasi HP (OTP) sebelum menyelesaikan transaksi.
3. **Berbelanja:** Budi meninjau keranjang per toko, lalu checkout (setelah login) dengan tujuan (ambil di tempat atau kirim ke alamat), catatan, dan metode pembayaran yang dipilih sesuai kombinasi yang dikunci.
4. **Membayar:** Untuk `ambil`, Budi dapat membayar tunai langsung di toko, transfer manual, atau online via Midtrans (QRIS/VA bank). Untuk `antar`, Budi wajib membayar di muka (transfer manual atau online). Ratis tidak menahan dana; status pembayaran online dicatat dari webhook Midtrans. Pesanan online yang belum dibayar dalam 24 jam otomatis dibatalkan dan stok dikembalikan.
5. **Melacak & menerima pesanan:** Budi melihat status `pending`, `diproses`, `selesai`, atau `dibatalkan`, daftar item, total, status pembayaran, dan riwayat perubahan status. Untuk `antar` berstatus `diproses`, Budi menekan **"Pesanan diterima"** setelah barang sampai sehingga pesanan menjadi `selesai`.
6. **Membatalkan:** Selagi pesanan `pending`, Budi membatalkan pesanan; stok kembali otomatis dan toko menerima notifikasi.
7. **Notifikasi:** Budi menerima notifikasi dalam aplikasi saat pesanannya diproses, selesai, atau dibatalkan.
8. **Riwayat:** Budi membuka riwayat pesanan untuk melihat pesanan lama dan memesan ulang produk yang masih tersedia (Could).
9. **Chat:** Setelah login, Budi membuka chat dengan pemilik toko (bukan staf) dari halaman toko/produk/pesanan dan berkirim pesan teks seputar produk atau pesanannya; pesan terlarang tampil sebagai bubble gagal kirim di layar Budi dan tidak sampai ke pemilik.
10. **Memberi ulasan:** Setelah pesanannya `selesai` (untuk `antar`: setelah Budi konfirmasi diterima; untuk `ambil`: setelah serah-terima di toko), Budi memberi rating bintang dan ulasan produk (boleh disertai foto/video) yang setelah lolos moderasi otomatis tampil publik beserta rating agregat produk. Ulasan tidak dapat diedit; penulis hanya dapat menghapusnya.

### 3.3 Matriks hak akses

| Aksi | Pelanggan | Pemilik UMKM | Staf/kasir | Admin |
| --- | --- | --- | --- | --- |
| Menelusuri toko, produk `aktif`, rating, ulasan, dan menyimpan ke keranjang lokal | Ya (tanpa login) | Ya | Ya | Hanya baca |
| Registrasi akun | Ya (publik: email/password atau Google) | Registrasi pemilik terpisah | Tidak (dibuat pemilik) | Tidak |
| Login dan logout | Ya (email/password atau Google; Google tanpa HP terverifikasi diarahkan verifikasi HP) | Ya | Ya | Ya |
| Checkout / membuat pesanan | Ya, hanya setelah login dan (untuk akun Google) HP terverifikasi | Hanya lewat kasir pemilik (PRD pemilik) | Tidak | Tidak |
| Melihat pesanannya sendiri | Ya | Hanya pesanan tokonya | Hanya pesanan tokonya | Hanya baca, nama pelanggan |
| Melihat pesanan orang lain | Tidak | Hanya pesanan tokonya | Hanya pesanan tokonya | Hanya baca monitoring |
| Membatalkan pesanan sendiri | Ya, hanya selagi `pending` | Ya, untuk pesanan tokonya | Ya, untuk pesanan tokonya | Tidak |
| Konfirmasi "Pesanan diterima" | Ya, hanya pesanannya sendiri berstatus `diproses` dengan `fulfillment = antar` | Tidak (toko menandai selesai untuk `ambil`) | Tidak | Tidak |
| Mengubah status pesanan (lainnya) | Tidak | Ya | Ya | Tidak |
| Chat dengan pemilik toko | Ya, hanya setelah login (dan HP terverifikasi bila via Google) | Ya, dengan pelanggannya | Tidak | Hanya audit pelanggaran |
| Melihat rating dan ulasan publik | Ya (tanpa login, nama pengulas tersamar) | Ya, ulasan produk tokonya | Ya, ulasan produk tokonya | Ya, termasuk yang disembunyikan |
| Menulis ulasan / mengunggah media ulasan | Ya, hanya setelah login dan hanya untuk produk dari pesanannya yang `selesai` | Tidak | Tidak | Tidak |
| Menghapus ulasan | Hanya ulasannya sendiri (edit tidak tersedia) | Tidak | Tidak | Menyembunyikan ulasan yang melanggar |
| Melaporkan ulasan | Ya, setelah login, atas ulasan terbit | Tidak | Tidak | Menindaklanjuti/menyembunyikan |
| Membayar online (Midtrans QRIS/VA) | Ya, untuk pesanannya sendiri | Melihat status di panel toko | Melihat status di panel toko | Hanya baca monitoring |
| Melihat kontak pemilik/toko yang tampil | Data publik toko | Miliknya | Ya | Hanya baca |
| Mengubah produk, stok, keuangan, atau toko | Tidak | Miliknya | Sebagian (stok) | Tidak |
| Mengelola notifikasi sendiri | Ya | Ya | Ya | Tidak |
| Mengubah profil sendiri | Ya | Ya | Ya | Ya |

## 4. Ruang lingkup, asumsi, dan dependensi

### 4.1 Termasuk dalam lingkup

- Registrasi pelanggan publik dan login/logout pelanggan dengan sesi berbasis JWT, termasuk **login via Google** (P19).
- Storefront publik yang terbuka tanpa login: daftar toko `aktif`, pencarian toko, kategori, pagination; halaman toko dengan pencarian produk di dalam toko; detail produk beserta rating agregat dan ulasan publik. Tamu boleh menyimpan produk di keranjang lokal; checkout/chat/ulasan sebagai tamu diarahkan ke login.
- Keranjang belanja lokal (dapat dipakai tamu di perangkatnya): tambah, ubah jumlah, hapus, peringatan stok; pengelompokan per toko; satu pesanan per toko. Login wajib saat checkout.
- Checkout: tujuan pesanan, alamat, catatan, pilihan pembayaran dengan kunci kombinasi — **tunai hanya untuk `ambil`**, **`antar` wajib bayar di muka** (transfer manual atau online via Midtrans QRIS/VA bank) — konfirmasi, dan pembuatan pesanan `pending`. Pesanan online yang belum dibayar 24 jam otomatis dibatalkan dan stok dikembalikan; pembayaran manual ditandai lunas oleh toko lewat tombol **"Tandai Dibayar"** di panel toko (tanpa unggah bukti transfer di Ratis).
- Riwayat pesanan pelanggan, detail pesanan, riwayat status, filter, pencarian kode.
- Pembatalan pesanan pelanggan selagi `pending`, dengan konfirmasi dan pengembalian stok otomatis.
- Notifikasi dalam aplikasi untuk pelanggan tentang perubahan status pesanannya.
- Profil pelanggan: melihat dan mengubah nama serta nomor HP; mengganti kata sandi (Could); alamat tersimpan (Could).
- Halaman UI role pelanggan sesuai bagian 9, termasuk state loading/kosong/error, toast, dialog konfirmasi, format Rupiah, waktu WIB, dan responsif mobile-first.
- Pembayaran online melalui Midtrans (P16): QRIS dan Virtual Account bank via Snap pada akun sandbox individu tim (uji coba integrasi di role pelanggan). Pembayaran manual (tunai khusus `ambil`/transfer manual di muka) tetap tersedia sebagai pilihan.
- Chat pelanggan–pemilik berbasis teks dengan moderasi otomatis berbasis AI (P17), dengan syarat **wajib login** untuk membuka dan mengirim chat; pesan terlarang tampil sebagai bubble gagal kirim di layar pengirim dan tidak sampai ke penerima. UI pelanggan dan endpoint chat dasar sudah ada; moderasi AI belum ada.
- Rating agregat produk dan ulasan produk yang dapat dibaca publik (P18), ditulis pelanggan yang login setelah pesanan `selesai` (untuk `antar`: sesudah pembeli konfirmasi diterima), tanpa fasilitas edit (hanya tambah/hapus); nama pengulas tersamar; media ulasan berupa **gambar/video saja** yang disimpan di **Cloudinary**. Moderasi AI sebelum tayang dan tombol Laporkan termasuk lingkup.
- Konfirmasi penerimaan oleh pembeli untuk pesanan `antar` (tombol "Pesanan diterima": `diproses -> selesai`) dan verifikasi nomor HP via OTP setelah login Google (P19).

### 4.2 Di luar lingkup

- Pembayaran manual (tunai khusus `ambil`/transfer manual di muka) dan pembayaran online via Midtrans sandbox (QRIS/VA bank, P16) termasuk target revisi 2.2–2.3. COD untuk `antar` (bayar tunai saat barang diterima) **ditunda ke fase berikutnya** sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan. Escrow, penarikan dana, pengembalian dana otomatis, verifikasi pembayaran manual oleh platform, onboarding Midtrans per toko, penyelesaian dana production ke tiap toko, unggah bukti transfer manual di Ratis, dan komisi platform tetap di luar lingkup; refund transaksi online dilakukan manual lewat dashboard Midtrans.
- Pembatalan pesanan setelah `diproses`, pesanan `selesai`, atau `dibatalkan`; tidak ada pengembalian dana.
- Mengubah item, harga, atau total pesanan setelah pesanan dibuat.
- Pembuatan pesanan manual dari panel toko (hanya kasir pemilik, mengikuti PRD pemilik); staf tidak membuat pesanan. Pesanan pelanggan hanya dibuat melalui storefront dan checkout.
- Pengiriman otomatis, integrasi kurir, pelacakan pengiriman real-time, pajak, dan voucher platform. **Pengecualian revisi 14 Des 2026:** Flash Sale (P20) berupa potongan harga langsung dari toko **masuk lingkup** sebagai revisi tersendiri; platform tidak mengadakan voucher/kupon.
- Wishlist/favorit, program loyalitas, komentar bebas di luar ulasan produk, dan balasan pemilik atas ulasan (masuk fase berikutnya). Rating agregat dan ulasan produk (P18) termasuk lingkup; chat pelanggan–pemilik (P17) termasuk lingkup dengan moderasi otomatis AI. Mengedit ulasan setelah terbit tidak tersedia (hanya hapus lalu tulis baru).
- Notifikasi email atau WhatsApp otomatis; notifikasi hanya di dalam aplikasi.
- Menyatukan keranjang dari banyak toko menjadi satu pesanan; satu pesanan hanya untuk satu toko.
- Registrasi pelanggan oleh admin, pemilik, atau staf; akun role lain mengikuti PRD masing-masing.
- Aplikasi mobile native; aplikasi web responsif cukup.

### 4.3 Asumsi

- Modul autentikasi dan RBAC sudah tersedia termasuk login dan registrasi publik role `CUSTOMER` (B1); penyesuaian lanjutan hanya untuk login Google dan verifikasi HP (B10).
- Storefront publik, kategori, pembuatan pesanan, field checkout lengkap, dan endpoint pesanan pelanggan (`/orders/me...`) sudah tersedia (B2–B7); pekerjaan lanjutan adalah B8–B11 pada bagian 15.1.
- Satu pesanan ditujukan ke satu toko berstatus `aktif`; hanya produk `isActive` dengan stok mencukupi yang dapat dipesan.
- Pembayaran manual dilakukan di luar sistem (tunai khusus `ambil`/transfer langsung di muka) dan ditandai lunas oleh toko; pembayaran online diproses gateway Midtrans. Sistem mencatat `paymentMethod` dan `paymentStatus` dari pesanan/webhook dan tidak menahan dana.
- Stok dikelola di satu lokasi per toko; stok dikurangi saat pesanan dibuat, dikembalikan tepat satu kali saat dibatalkan.
- Kategori produk bersifat global dan dikelola admin; toko `pending`, `ditolak`, atau `nonaktif` tidak menerima pesanan.
- Semua nominal bilangan bulat rupiah tanpa desimal; semua waktu disimpan UTC dan ditampilkan WIB; semua teks berbahasa Indonesia.
- Keranjang disimpan di perangkat pengguna (mis. `localStorage`), termasuk untuk tamu; tidak ada keranjang server-side pada versi ini. Login wajib saat checkout, dan keranjang lokal dipertahankan melewati login.
- Jumlah data demo kecil, sehingga pagination sederhana sudah cukup.
- Pelanggan memakai browser modern di ponsel, tablet, atau desktop; pengguna dapat melihat produk dan mengisi keranjang lokal tanpa login sampai ia memilih checkout/chat/ulasan, saat itu login/registrasi wajib.
- Token JWT berlaku 8 jam, login dibatasi 10 percobaan per menit per alamat IP, dan status akun diperiksa pada setiap permintaan. Nilai ini mengikuti kode saat ini dan harus sama di semua PRD role (PRD Admin awalnya mengusulkan 1 jam dan 5 percobaan per menit; samakan dengan nilai di kode).
- Angka konfigurasi seperti ukuran halaman, batas jumlah item per pesanan (99 per produk sesuai backend), dan panjang catatan adalah usulan awal yang boleh disesuaikan tim.
- Login via Google memerlukan `GOOGLE_CLIENT_ID` pada backend dan frontend; profil Google hanya memberi nama, email terverifikasi, dan subject — nomor HP dan password lokal boleh kosong untuk akun Google.
- Pembayaran online memakai satu akun Midtrans sandbox milik individu/tim (`MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`) sebagai uji coba integrasi di role pelanggan, bukan akun per toko; selama belum dikonfigurasi, opsi online disembunyikan dan pembayaran manual tetap dapat dipakai.
- Media ulasan disimpan di Cloudinary dan memerlukan kredensial backend (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`); secret hanya di environment backend dan unggahan memakai signature dari backend. Bila Cloudinary belum dikonfigurasi, ulasan teks/rating tetap dapat dikirim dan unggahan media dimatikan.
- Ulasan hanya dapat ditulis untuk produk pada item pesanan milik pelanggan sendiri yang berstatus `selesai` (untuk `antar`, setelah pembeli konfirmasi diterima), satu ulasan aktif per item pesanan; rating disimpan 1–5 dan ditampilkan sebagai rata-rata satu desimal. Ulasan tidak dapat diedit; penulis dapat menghapus lalu menulis baru.
- Kombinasi bayar dikunci: `Tunai` hanya bila `fulfillment = ambil`; `antar` wajib transfer manual di muka atau online. COD `antar` ditunda sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan.
- Pesanan online yang belum dibayar dalam 24 jam sejak dibuat otomatis dibatalkan (stok kembali); pembayaran manual tidak memakai unggah bukti dan ditandai lunas oleh toko lewat panel toko.
- Verifikasi HP memakai OTP (WhatsApp, SMS sebagai fallback) melalui provider yang dikonfigurasi tim lewat environment; nomor HP akun Google wajib dilengkapi/terverifikasi sebelum transaksi, sedangkan akun lama dengan nomor HP dari registrasi password tidak digerbang ulang.
- Moderasi AI untuk chat dan ulasan memakai layanan konfigurasi tim lewat environment dengan deteksi pola kontak pribadi dan daftar kata kasar sebagai jaring pengaman; bila layanan AI tidak tersedia, deteksi pola tetap berjalan dan teks yang tidak dapat dipastikan aman tidak diteruskan/ditayangkan.

### 4.4 Dependensi

| Dependensi | Dibutuhkan untuk | Catatan |
| --- | --- | --- |
| Modul autentikasi dan RBAC | Registrasi, login, proteksi rute, isolasi data pelanggan | Harus mengizinkan role `CUSTOMER` login; `customerId` selalu dari token |
| Google Identity (OAuth) | Login/registrasi via Google (P19) | Backend memverifikasi ID token; memerlukan `GOOGLE_CLIENT_ID` |
| Provider OTP WhatsApp/SMS | Verifikasi nomor HP pasca-Google (P19) | Dikonfigurasi lewat environment (provider agregator setara); kode 6 digit kedaluwarsa 5 menit |
| Layanan moderasi AI | Saring chat dan ulasan real-time (P17/P18) | Dikonfigurasi lewat environment; deteksi pola kontak/kata kasar sebagai fallback |
| Penjadwal backend (scheduler) | Auto-batal pesanan online lewat 24 jam (P16) | Pekerjaan berkala backend; stok kembali tepat satu kali dalam transaksi |
| Storefront publik | Jelajah toko, kategori, produk, rating, ulasan (baca) | `GET /public/*` sudah ada; hanya toko `aktif`; rating/ulasan target 2.2 |
| Modul pesanan | Checkout, status, riwayat, pembatalan | `POST /orders` dan endpoint `/orders/me...` sudah ada |
| Modul stok | Validasi stok saat checkout, pengembalian saat pembatalan | Transaksi database; stok tidak boleh negatif |
| Modul kategori | Filter kategori dan pengelompokan produk | Dikelola admin |
| Modul notifikasi internal | Notifikasi pelanggan | Hanya di dalam aplikasi; perlu dukungan notifikasi ke pelanggan |
| Modul verifikasi admin | Toko hanya tampil dan menerima pesanan saat `aktif` | Toko `nonaktif` menghentikan pesanan baru |
| Midtrans Snap | Pembayaran online QRIS/VA bank (P16) | Satu akun sandbox individu tim untuk uji integrasi; webhook publik terverifikasi signature; settlement production per toko di luar lingkup v2.3 |
| Cloudinary | Penyimpanan media ulasan gambar/video (P18) | Unggah langsung bertanda tangan dari backend; secret hanya di backend |
| Penyimpanan berkas | Foto produk dan foto toko pada storefront | Opsional; placeholder jika kosong (terpisah dari media ulasan di Cloudinary) |
| Database dan seeding | Semua halaman dan data demo | Data harus mencakup akun pelanggan, toko aktif, produk, pesanan di semua status |

## 5. Daftar fitur dan prioritas

Prioritas memakai skema MoSCoW: Must (wajib ada untuk lomba), Should (sangat diinginkan), Could (dikerjakan jika waktu tersisa).

| ID | Fitur | User story | Halaman | Prioritas |
| --- | --- | --- | --- | --- |
| P1 | Registrasi pelanggan | Sebagai calon pelanggan, saya membuat akun agar bisa memesan dan melacak pesanan | Registrasi pelanggan | Must |
| P2 | Login dan logout | Sebagai pelanggan, saya masuk dan keluar agar data pesanan saya aman | Login pelanggan | Must |
| P3 | Jelajah toko | Sebagai pelanggan, saya melihat daftar toko aktif, mencari, dan memfilter kategori agar menemukan penjual | Beranda / storefront | Must |
| P4 | Halaman toko | Sebagai pelanggan, saya melihat profil toko dan katalog produk aktif agar tahu apa yang dijual | Detail toko | Must |
| P5 | Detail produk | Sebagai pelanggan, saya melihat harga, stok, kategori, dan deskripsi produk agar bisa memutuskan membeli | Detail produk | Must |
| P6 | Keranjang | Sebagai pelanggan, saya menambah, mengubah jumlah, dan menghapus produk sebelum checkout | Keranjang | Must |
| P7 | Checkout | Sebagai pelanggan, saya membuat pesanan per toko dengan tujuan, catatan, dan metode pembayaran di luar sistem | Checkout | Must |
| P8 | Riwayat dan detail pesanan | Sebagai pelanggan, saya melihat pesanan saya, item, total, status, dan riwayat perubahan | Pesanan saya / Detail pesanan | Must |
| P9 | Pembatalan pesanan pelanggan | Sebagai pelanggan, saya membatalkan pesanan saya selagi `pending`, lalu stok dikembalikan | Detail pesanan | Should |
| P10 | Notifikasi pesanan | Sebagai pelanggan, saya diberi tahu saat pesanan diproses, selesai, atau dibatalkan | Notifikasi | Should |
| P11 | Profil pelanggan | Sebagai pelanggan, saya melihat dan mengubah data akun saya | Profil saya | Should |
| P12 | Ganti kata sandi | Sebagai pelanggan, saya mengganti password sendiri agar akun aman | Profil saya | Could |
| P13 | Alamat tersimpan | Sebagai pelanggan, saya menyimpan alamat agar checkout lebih cepat | Profil saya / Checkout | Could |
| P14 | Pesan ulang | Sebagai pelanggan, saya memesan ulang produk dari pesanan lama bila masih tersedia | Detail pesanan | Could |
| P15 | Cari produk lintas toko | Sebagai pelanggan, saya mencari produk dari semua toko aktif tanpa membuka toko satu per satu | Beranda / storefront | Could |
| P16 | Pembayaran online Midtrans (QRIS/VA bank) + expiry 24 jam | Sebagai pelanggan, saya bisa membayar pesanan secara online (QRIS atau VA bank via Midtrans sandbox) selain membayar langsung di toko untuk pengambilan | Checkout / Status pembayaran | Must (aktif bila kredensial Midtrans sandbox dikonfigurasi) |
| P17 | Chat pelanggan–pemilik dengan moderasi AI (wajib login) | Sebagai pelanggan yang sudah login, saya bisa chat teks dengan pemilik tanpa membagikan kontak pribadi atau konten terlarang | Chat pelanggan / Chat pemilik | Should |
| P18 | Rating dan ulasan produk + media | Sebagai pelanggan, saya melihat rating dan ulasan produk dan—setelah membeli, pesanan selesai, dan (untuk antar) saya konfirmasi diterima—saya bisa memberi rating/ulasan dengan foto/video agar pembeli lain terbantu | Detail produk / Detail pesanan / Form ulasan | Must |
| P19 | Login via Google + verifikasi nomor HP OTP | Sebagai pelanggan, saya masuk atau mendaftar dengan akun Google, lalu melengkapi nomor HP terverifikasi agar bisa bertransaksi | Login pelanggan / Registrasi pelanggan / Profil | Must |
| P20 | Flash Sale (diskon langsung toko) | Sebagai pelanggan, saya melihat produk berdiskon hari ini dengan harga coret dan countdown agar bisa memanfaatkan harga spesial | Beranda / storefront | Must (UI demo; field harga diskon backend menyusul) |

## 6. Spesifikasi fungsional per fitur

### P1 Registrasi pelanggan

- **Deskripsi:** pendaftaran publik yang membuat akun pelanggan baru ber-role `CUSTOMER`, tanpa membuat toko dan tanpa verifikasi admin. Alternatif tanpa form adalah login via Google (P19).
- **Input:** nama (wajib, 2 sampai 100 karakter), email (wajib, format valid, unik, disimpan huruf kecil), nomor HP (wajib, 8 sampai 20 karakter, boleh diawali `+62`), password (wajib, 8 sampai 72 karakter), dan konfirmasi password (wajib, sama dengan password).
- **Alur sukses:** sistem memvalidasi input, memastikan email belum dipakai akun mana pun, membuat hash password bcrypt, menyimpan akun role `CUSTOMER` dengan `isActive = true`, lalu menerbitkan token JWT. Setelah berhasil, pelanggan diarahkan ke storefront dengan pesan sukses. Kolom nama dan nomor HP disimpan sebagai snapshot sumber `customerName`/`customerPhone` saat pesanan dibuat.
- **Alur gagal:** input tidak valid mendapat 400 dengan pesan per kolom; email yang sudah terdaftar mendapat 409; konfirmasi password tidak sama mendapat 400.
- **Kasus tepi:** tidak ada verifikasi email pada versi ini; tidak ada pemulihan kata sandi lewat email; email tidak dapat dipakai akun role lain; registrasi pelanggan tidak bisa dipanggil dengan token yang sudah login.
- **Kondisi implementasi:** `POST /auth/register-customer` sudah tersedia (validasi per kolom, email unik 409, bcrypt, token JWT) dan `POST /auth/login` sudah mengizinkan role `CUSTOMER`.

### P2 Login dan logout

- **Deskripsi:** pintu masuk pelanggan ke area pelanggan. Autentikasi memakai email dan password dan menghasilkan token JWT.
- **Input:** email (wajib, format valid) dan password (wajib).
- **Alur sukses:** backend mencocokkan hash password, memastikan role `CUSTOMER` dan akun `isActive`, lalu mengirim token dan data pengguna. Frontend menyimpan token dan mengarahkan ke halaman tujuan (`next`, mis. checkout/keranjang/chat/ulasan yang tertunda, atau beranda `/`). Login memakai **satu halaman bersama `/masuk` untuk semua role**; setelah berhasil, pengguna dialihkan sesuai role (pelanggan ke `next` atau `/`, role lain ke areanya masing-masing). Pengguna yang sudah login membuka `/masuk` langsung dialihkan. Halaman `/masuk` dan `/daftar` juga menyediakan **tombol "Masuk dengan Google"** (P19).
- **Alur gagal:** kredensial salah selalu menghasilkan pesan umum "Email atau password salah" tanpa menyebut mana yang salah. Akun dinonaktifkan mendapat pesan khusus. Percobaan berlebihan ditahan sementara dengan rate limit.
- **Logout:** token dihapus dari penyimpanan frontend; keranjang lokal tidak dihapus; pengguna diarahkan ke halaman login atau storefront publik.
- **Kasus tepi:** token kedaluwarsa menghasilkan 401 dan pengguna diarahkan ke login dengan pesan sesi berakhir; token pelanggan tidak bisa dipakai di endpoint admin, owner, atau staff (403); akun yang dinonaktifkan admin tidak bisa login dan token lama ditolak pada permintaan berikutnya; rute panel toko ditolak untuk pelanggan. Pengunjung tanpa token yang membuka `/pelanggan/...` (termasuk checkout, chat, dan form ulasan) dialihkan ke `/masuk?next=<rute asal>`; `/keranjang` tetap dapat dibuka sebagai tamu (keranjang lokal).
- **Kondisi implementasi:** `POST /auth/login` sudah mengizinkan role `CUSTOMER`; `POST /auth/google` (P19) belum tersedia.

### P3 Jelajah toko

- **Deskripsi:** storefront publik untuk menemukan UMKM yang aktif. Tidak perlu login.
- **Daftar toko:** kartu toko berisi foto, nama, deskripsi singkat, jumlah produk, dan tautan ke halaman toko. Hanya toko berstatus `aktif` yang tampil; toko `pending`, `ditolak`, atau `nonaktif` tidak tampil dan halamannya 404.
- **Pencarian dan filter:** pencarian `q` mencocokkan nama toko atau deskripsi (tidak peka huruf besar kecil), pengurutan terbaru, pagination default 10 baris maksimal 50; jumlah hasil ditampilkan; tombol reset; state kosong yang ramah. Filter kategori menerapkan pada produk di halaman toko (P4) dan pada daftar toko melalui query `category` (slug kategori; hanya toko aktif yang memiliki produk aktif pada kategori tersebut).
- **Kategori:** daftar kategori aktif global (`GET /public/categories`) untuk filter produk dan pengelompokan; kategori nonaktif tidak muncul sebagai filter.
- **Kasus tepi:** pencarian tanpa hasil menampilkan pesan kosong; backend lambat menampilkan kerangka loading dengan teks "Menyiapkan data, mohon tunggu"; saat tidak ada toko aktif, pesan kosong, bukan error. Pengunjung tanpa login hanya melihat (tidak diarahkan ke login hanya karena membuka/mencari halaman publik).
- **Kondisi implementasi:** `GET /public/shops` menyediakan `q`, `category`, `page`, `limit`; endpoint hanya mengembalikan toko `aktif` yang cocok dengan filter.

### P4 Halaman toko

- **Deskripsi:** halaman detail toko berdasarkan `slug`.
- **Data yang ditampilkan:** nama toko, `slug`, deskripsi, alamat, nomor HP publik toko, foto usaha, status `aktif`, kategori produk, dan katalog produk aktif. Kontak pemilik pribadi dan data keuangan tidak tampil.
- **Produk:** daftar produk `isActive`; setiap produk menampilkan foto, nama, kategori, harga (Rupiah), stok, satuan stok, **rating agregat** (`ratingAvg` satu desimal dan `ratingCount`, atau teks "Belum ada penilaian" bila belum ada ulasan), badge "Stok menipis" (stok <= `minStock`) dan "Stok habis" (stok 0); produk stok 0 tetap tampil tetapi tidak dapat dipesan; tombol "Tambah ke keranjang" dinonaktifkan bila stok habis atau toko tidak aktif (tamu boleh menambah ke keranjang lokal); pencarian nama, filter kategori, dan pengurutan tersedia di UI.
- **Kasus tepi:** slug tidak ditemukan atau toko tidak `aktif` mendapat 404 dengan pesan ramah; toko tanpa produk menampilkan katalog kosong; produk nonaktif tidak tampil.
- **Kondisi implementasi:** `GET /public/shops/:slug` mengembalikan produk aktif dengan `price`, `stock`, `stockUnit`, `category`; tidak ada endpoint kategori per toko terpisah; filter di sisi klien.

### P5 Detail produk

- **Deskripsi:** halaman produk dalam konteks toko.
- **Data yang ditampilkan:** nama, kategori, harga, stok, satuan, `minStock` (bila tersedia), deskripsi, foto, nama toko + tautan ke halaman toko, badge stok, **ringkasan rating** (rata-rata satu desimal, jumlah ulasan, distribusi bintang 5–1), dan **daftar ulasan publik** (nama pengulas tersamar, bintang, teks, media gambar/video, waktu WIB) dengan pagination.
- **Interaksi:** pilih jumlah (bilangan bulat 1 sampai min(99, stok)), tombol tambah ke keranjang, tombol "Pesan sekarang" (tambah ke keranjang lalu ke checkout), tombol chat ke pemilik, tautan kembali ke toko; jumlah tidak boleh melebihi stok. Bagi **pengunjung tanpa login**, halaman ini tetap dapat dibuka, rating/ulasannya dapat dibaca, dan tambah ke keranjang berhasil ke keranjang lokal; hanya checkout, chat, dan tulis ulasan yang mengarahkan ke `/masuk?next=...` (Pesan sekarang mengisi keranjang lokal lalu mengarahkan ke login dengan `next` ke checkout toko itu).
- **Kasus tepi:** produk nonaktif, toko tidak aktif, atau produk tidak ditemukan mendapat 404; stok berubah setelah halaman dimuat, validasi ulang saat checkout; produk stok habis tidak bisa ditambahkan; produk tanpa ulasan menampilkan "Belum ada penilaian" dan pesan kosong untuk daftar ulasan (bukan error).
- **Kondisi implementasi:** data produk diambil dari respons halaman toko (`GET /public/shops/:slug`); daftar ulasan dan ringkasan rating memakai endpoint publik baru `GET /public/products/:id/reviews` (P18, target 2.2). Kolom `ratingAvg`/`ratingCount` pada respons produk adalah target 2.2.

### P6 Keranjang

- **Deskripsi:** keranjang lokal di perangkat pengguna; pengunjung tanpa login boleh menambah/mengubah keranjang lokal dan membuka `/keranjang`. Login wajib baru saat checkout.
- **Isi keranjang:** produk, toko, nama produk, harga saat ditambahkan, foto, stok, jumlah; **satu keranjang per toko** (grup per toko); satu pesanan hanya untuk satu toko; tombol checkout per toko.
- **Aturan:** jumlah bilangan bulat 1 sampai 99 per produk (sesuai backend) dan tidak melebihi stok terakhir yang diketahui; peringatan bila stok berubah; total = Σ (jumlah x harga satuan) per toko, dihitung ulang server-side saat checkout (tanpa ongkir/promo pada versi ini); produk yang sudah tidak dijual atau stok habis ditandai dan tidak bisa dipesan; harga disimpan server saat pesanan dibuat (perubahan harga setelah masuk keranjang tidak mengikat; checkout memakai harga terbaru).
- **Penyimpanan:** `localStorage` (atau sejenisnya); keranjang bertahan saat reload; keranjang dibersihkan per toko setelah checkout toko itu sukses; tidak tersinkron antar perangkat.
- **Kasus tepi:** keranjang kosong menampilkan ajakan belanja; produk duplikat menambah jumlah pada entri yang sama; menghapus toko dari keranjang menghapus seluruh grup toko itu.

### P7 Checkout

- **Deskripsi:** pembuatan pesanan untuk satu toko.
- **Syarat:** pelanggan sudah login (jika belum, arahkan ke login/registrasi lalu kembali ke checkout); toko `aktif`; minimal satu produk; stok mencukupi saat submit.
- **Input pesanan:** **tujuan (`fulfillment`)** — `ambil` (ambil di tempat, default backend saat ini) atau `antar` (kirim); **alamat** wajib bila `antar` (10 sampai 300 karakter); **catatan** opsional (maksimal panjang yang ditentukan); **metode pembayaran** yang dipilih pelanggan dengan kunci kombinasi: `Tunai` (bayar langsung di toko, **hanya untuk `ambil`**), `Transfer Bank` (transfer manual di muka langsung ke rekening toko, untuk `ambil` maupun `antar`), atau `Online` (**Midtrans sandbox**: QRIS atau Virtual Account bank melalui Snap, P16). Kombinasi `antar` + `Tunai` (COD) ditolak backend dan tidak ditawarkan UI sampai SOP pengantaran/area layanan/rekonsiliasi kurir ditetapkan; data penerima memakai nama dan nomor HP akun pelanggan (snapshot disimpan sebagai `customerName`/`customerPhone`). Pembayaran manual dilakukan di luar sistem; tidak ada unggah bukti transfer di Ratis dan status manual diubah toko lewat tombol **"Tandai Dibayar"** di panel toko. Pembayaran online diproses Midtrans; Ratis hanya mencatat `paymentStatus` dari webhook. Status pembayaran (`paymentStatus`) **tidak** dikirim klien: untuk pembayaran manual server mengisinya `belum`; untuk pembayaran online server mengisinya `menunggu` setelah transaksi Snap dibuat, dan pesanan online yang belum dibayar dalam 24 jam otomatis dibatalkan dengan stok dikembalikan.
- **Ringkasan sebelum kirim:** item per toko, harga satuan, subtotal, total, tujuan, alamat, catatan, metode pembayaran; tombol kirim berstatus loading dan nonaktif saat permintaan berjalan agar tidak terkirim dua kali; konfirmasi akhir sebelum membuat pesanan.
- **Alur sukses:** backend memvalidasi ulang harga, stok, status toko, dan kunci kombinasi tujuan×pembayaran dalam satu transaksi database; membuat pesanan `pending` dengan kode pesanan unik `RTS-YYYYMMDD-XXXX`, `total` integer rupiah, snapshot nama produk + harga saat pesanan dibuat, `customerId` dari token; mengurangi stok tepat sekali + `stock_movements` `OUT`; mencatat riwayat status awal `pending` oleh pelanggan; memberi notifikasi ke pemilik dan staf aktif toko (`order_new`); mengosongkan grup keranjang toko itu; mengarahkan ke halaman konfirmasi pesanan + detail pesanan dengan kode, total, tujuan, dan instruksi pembayaran sesuai metode yang dipilih (tunai: bayar di kasir saat pengambilan; transfer manual: bayar di muka ke rekening toko di luar sistem lalu toko menandai dibayar; online: tombol Snap Midtrans + status pembayaran + keterangan batas 24 jam). Bila metode `Online` dipilih, backend juga membuat transaksi Snap (P16) dan `paymentStatus` menjadi `menunggu`.
- **Alur gagal:** input tidak valid 400; produk tidak valid/sudah tidak dijual 400; stok tidak mencukupi 409 dengan nama produk; toko tidak `aktif` 409; kode pesanan gagal dibuat 409; pesanan tanpa produk ditolak; total <= 0 ditolak; aksi ganda dicegah; tidak ada partial success — pesanan tidak disimpan setengah jadi.
- **Kasus tepi:** harga berubah antara melihat keranjang dan checkout, sistem memakai harga terbaru dan menampilkan peringatan; stok berkurang oleh pembeli lain, tampilkan error lalu perbarui keranjang; jumlah per produk maksimal 99 (backend); satu pesanan hanya satu toko; `customerName`/`customerPhone` di snapshot dari akun pelanggan; total dihitung server, bukan dipercaya dari klien.
- **Kondisi implementasi:** `CreateOrderDto` sudah menerima `shopSlug`, `items`, `fulfillment`, `address` (wajib 10–300 karakter saat `antar`), `note` (maksimal 300), dan `paymentMethod` (`Tunai`/`Transfer Bank`). Nilai `Online` (Midtrans sandbox akun individu), validasi kunci kombinasi (`antar`+`Tunai` ditolak), auto-batal 24 jam, dan tombol Tandai Dibayar di panel toko adalah target 2.3 (B8). `paymentStatus` tidak ada di DTO sehingga ditolak 400, dan service selalu mengisi `belum` untuk pembayaran manual. Respons pembuatan pesanan memuat toko, item, total, tujuan, dan metode pembayaran untuk halaman konfirmasi.

### P8 Riwayat dan detail pesanan

- **Deskripsi:** pelanggan melihat pesanan miliknya sendiri.
- **Daftar pesanan:** kolom kode pesanan, tanggal WIB, nama toko, jumlah item, total, status dengan badge warna, dan aksi "Lihat detail"; filter status (`pending`, `diproses`, `selesai`, `dibatalkan`), rentang tanggal, pencarian kode, pagination 10 baris; pesanan terbaru di atas; hanya pesanan dengan `customerId` = pengguna yang login; state kosong.
- **Detail pesanan:** kode, tanggal dibuat, toko (nama + tautan), status, tujuan, alamat, catatan, metode pembayaran, status pembayaran, total, daftar item (nama produk snapshot, jumlah, harga satuan, subtotal), **riwayat perubahan status** (dari, ke, waktu, catatan/alasan, pelaku), waktu `completedAt`/`cancelledAt`, alasan pembatalan bila `dibatalkan`; tidak ada tombol mengubah item/total; tombol kembali. Untuk pesanan `antar` berstatus `diproses`, halaman menampilkan tombol **"Pesanan diterima"** (konfirmasi penerimaan oleh pembeli, lihat di bawah). Untuk pesanan `selesai`, setiap item yang belum diulas menampilkan tombol **"Beri ulasan"** (dan label "Sudah diulas" bila sudah, beserta tombol hapus ulasan sendiri, P18); untuk pembayaran online yang belum lunas, halaman menampilkan tombol **"Bayar sekarang"** (P16).
- **Aturan hitung/tampilan:** nominal Rupiah tanpa desimal; waktu WIB; snapshot produk tidak berubah meski produk diedit/dihapus toko; produk terkait yang sudah dihapus tetap menampilkan nama snapshot.
- **Kasus tepi:** pesanan milik pelanggan lain atau tidak ada mendapat 403 atau 404 dan data tidak tampil; filter tanpa hasil menampilkan reset; detail dimuat ulang bila status berubah.
- **Konfirmasi diterima (antar):** pada pesanan miliknya sendiri berstatus `diproses` dengan `fulfillment = antar`, pelanggan dapat menekan **"Pesanan diterima"** (dialog konfirmasi) sehingga status menjadi `selesai` dengan `completedAt` dan riwayat tercatat sebagai pelaku pelanggan; setelah itu tombol hilang dan ulasan untuk item pesanan ini terbuka. Untuk `ambil`, status `selesai` tetap ditandai toko saat serah-terima. Aksi pada pesanan orang lain 403/404 dan pada status lain 409.
- **Kondisi implementasi:** `GET /orders/me` dan `GET /orders/me/:id` sudah tersedia; data dibatasi `customerId` dari token dan pesanan orang lain menghasilkan 404. Endpoint konfirmasi diterima `POST /orders/me/:id/confirm-receipt` adalah target 2.3 (B8).

### P9 Pembatalan pesanan pelanggan

- **Deskripsi:** pelanggan membatalkan pesanannya sendiri selagi `pending`.
- **Syarat:** pesanan milik pelanggan dan status `pending`, diperiksa ulang backend dalam transaksi; tombol hanya tampil untuk pesanan `pending` miliknya; konfirmasi dialog sebelum membatalkan.
- **Alur:** pelanggan menekan Batalkan, membaca konfirmasi, mengisi **alasan opsional** (maksimal 300 karakter; alasan wajib hanya untuk pemilik atau staf, sesuai aturan bisnis staf), lalu mengonfirmasi. Backend dalam transaksi memeriksa status masih `pending`, mengubah ke `dibatalkan`, mengisi `cancelledAt`, menyimpan `cancelReason`, mencatat riwayat status dengan pelaku pelanggan, **mengembalikan stok tepat satu kali** + `stock_movements`, dan **tidak membuat pemasukan keuangan**. Toko menerima notifikasi pembatalan; pelanggan melihat status `dibatalkan`.
- **Kasus tepi:** aksi pada pesanan yang sudah `diproses`, `selesai`, `dibatalkan`, atau bukan milik pelanggan mendapat 409 atau 403/404; klik ganda ditahan; pembatalan kedua kali tidak mengembalikan stok lagi; **pengembalian stok tepat satu kali untuk item yang produknya masih ada** (item produk yang sudah dihapus toko dilewati); pesanan `dibatalkan` bersifat final. Untuk pesanan dengan pembayaran online yang belum dibayar, transaksi Midtrans di-expire/cancel; yang sudah `dibayar`, refund dilakukan manual lewat dashboard Midtrans (P16).
- **Kondisi implementasi:** `PATCH /orders/me/:id/cancel` sudah tersedia; hanya `pending` milik pelanggan, pengembalian stok tepat satu kali, riwayat status, dan notifikasi toko mengikuti bagian 7 dan PRD pemilik/staf.

### P10 Notifikasi pesanan pelanggan

- **Deskripsi:** pemberitahuan internal untuk pelanggan.
- **Pemicu minimal:** pesanan pelanggan berhasil dibuat; pesanan `diproses`; pesanan `selesai` (termasuk dari konfirmasi diterima pembeli); pesanan `dibatalkan` (termasuk auto-batal online lewat 24 jam); pembayaran online berhasil (`paymentStatus` menjadi `dibayar` dari webhook); pesan chat masuk baru dari pemilik. Pemicu opsional: pengingat pembayaran di luar sistem (Could).
- **Tampilan:** ikon lonceng di header dengan badge jumlah belum dibaca; dropdown 5 notifikasi terbaru; halaman notifikasi lengkap; filter belum dibaca; "Tandai semua dibaca"; tiap item berisi judul, pesan singkat, waktu WIB, status baca, tautan ke detail pesanan.
- **Perilaku:** polling berkala (mis. 30 detik) dan saat tab kembali aktif; menandai dibaca mengurangi badge; tidak ada email/WhatsApp; jika pesanan terkait sudah tidak ada, tautan ke daftar pesanan.
- **Kondisi implementasi:** notifikasi pelanggan sudah dibuat saat pesanan dibuat/dibatalkan dan saat toko mengubah status (`order_processed`, `order_completed`, `order_cancelled`). Endpoint `GET /notifications`, `PATCH /notifications/:id/read`, dan `PATCH /notifications/read-all` sudah tersedia, termasuk ringkasan jumlah belum dibaca. Notifikasi pembayaran online berhasil, auto-batal 24 jam, dan chat masuk ditambahkan bersama B8/B9 (P16/P17, target 2.3); notifikasi ulasan baru tetap ke pemilik toko.

### P11 Profil pelanggan

- **Deskripsi:** halaman data akun pelanggan.
- **Data yang ditampilkan:** nama, email, nomor HP, role `CUSTOMER`, metode login (`Email`/`Google`), status verifikasi nomor HP, status akun, tanggal daftar. Untuk akun Google yang nomor HP-nya masih kosong/belum terverifikasi, halaman menampilkan kartu **"Lengkapi nomor HP"** dengan tombol verifikasi OTP (P19) dan keterangan bahwa transaksi (checkout/chat/ulasan) terkunci sampai verifikasi selesai.
- **Perubahan:** pelanggan dapat mengubah nama dan nomor HP; mengganti nomor HP pada akun Google wajib verifikasi OTP atas nomor baru sebelum berlaku untuk transaksi; email read-only atau mengikuti kebijakan tim (perubahan email wajib konfirmasi bila diizinkan); tidak dapat mengubah role, status akun, atau data pemilikan toko; perubahan nama/nomor HP **tidak** mengubah snapshot pada pesanan lama.
- **Kasus tepi:** input tidak valid 400; email duplikat 409; nomor HP yang sudah tertaut akun lain 409; pelanggan hanya bisa membaca/mengubah profil sendiri.
- **Kondisi implementasi:** `GET /auth/me` mengembalikan `name`, `email`, `phone`, `role`, `isActive`, dan `createdAt`; `PATCH /auth/me` untuk nama dan nomor HP sudah tersedia (email tetap tidak dapat diubah pelanggan). Status `phoneVerifiedAt` dan alur OTP (P19) adalah target 2.3 (B10).

### P12 Ganti kata sandi (Could)

- **Deskripsi:** pelanggan mengganti password sendiri.
- **Input:** password lama, password baru (8 sampai 72 karakter), konfirmasi password baru; password baru tidak boleh sama dengan password lama; validasi kolom wajib; tombol tampilkan/sembunyikan password.
- **Perilaku:** password lama harus cocok (400 jika salah); setelah sukses form dikosongkan + toast; kebijakan sesi mengikuti implementasi auth (token lama berlaku sampai kedaluwarsa, sesuai PRD staf, kecuali diputuskan lain); tidak ada reset password lewat email pada versi ini. Fitur ini hanya berlaku untuk akun dengan password lokal; akun Google-only (P19) menampilkan keterangan bahwa akun masuk via Google dan tidak memiliki password lokal.
- **Kondisi implementasi:** `PATCH /auth/me/password` sudah tersedia; password baru wajib berbeda dari password lama dan konfirmasi harus sama.

### P13 Alamat tersimpan (Could)

- **Deskripsi:** pelanggan menyimpan alamat pengiriman untuk checkout `antar`.
- **Perilaku:** tambah, ubah, hapus, pilih alamat default; memilih alamat tersimpan mengisi kolom alamat checkout; data pribadi hanya dapat diakses pemiliknya; tidak ditampilkan ke toko selain alamat pada pesanan yang dibuat.
- **Kondisi implementasi:** sudah tersedia melalui model `CustomerAddress` dan endpoint `GET/POST /me/addresses`, `PATCH/DELETE /me/addresses/:id`; alamat pertama otomatis menjadi default, dan menghapus alamat default mempromosikan alamat terbaru berikutnya. UI alamat tersimpan belum dibuat.

### P14 Pesan ulang (Could)

- **Deskripsi:** dari detail pesanan, pelanggan menambahkan kembali item ke keranjang toko yang sama.
- **Perilaku:** hanya produk yang masih ada, `isActive`, toko `aktif`, dan stok mencukupi yang bisa dipesan; harga memakai harga terbaru; pesanan lama tidak berubah.
- **Kondisi implementasi:** `POST /orders/me/:id/reorder` sudah tersedia dan mengembalikan data siap-keranjang (harga/stok terbaru) beserta daftar item yang dilewati; endpoint tidak mengubah pesanan lama maupun stok. Tombol "Pesan ulang" di UI belum dipasang.

### P15 Cari produk lintas toko (Could)

- **Deskripsi:** pencarian produk dari seluruh toko `aktif` tanpa membuka toko satu per satu.
- **Tampilan:** pada storefront, tab "Toko | Produk"; tab Produk menampilkan kartu produk (foto, nama, harga, badge stok, **rating agregat**, nama toko dengan tautan) dengan pencarian `q`, filter kategori, dan pagination.
- **Aturan:** hanya produk `isActive` dari toko `aktif`; produk stok 0 tampil tetapi tidak dapat ditambahkan; keranjang tetap dikelompokkan per toko. Pengunjung tanpa login dapat membuka kartu produk dan menambah ke keranjang lokal; checkout mengarahkan ke login.
- **Kasus tepi:** tanpa hasil menampilkan pesan kosong dengan tombol Reset; backend lambat menampilkan kerangka loading.
- **Kondisi implementasi:** `GET /public/products` (query `q`, `category`, `page`, `limit`) sudah tersedia; kolom rating pada respons produk adalah target 2.2 (P18). Tanpa P15, pencarian produk hanya tersedia di halaman toko (P4).

### P16 Pembayaran online via Midtrans — QRIS dan VA bank (target revisi 2.2)

> **Status:** belum diimplementasikan. Tim mendaftarkan Midtrans sebagai **bisnis individu** dan memakai akun **sandbox** tersebut sebagai uji coba (proof of concept) apakah integrasi Midtrans dapat dipasangkan pada role pelanggan; ini bukan akun per toko dan bukan production. Pembayaran manual tetap tersedia sebagai pilihan. Fitur ini diaktifkan hanya bila kredensial sandbox dikonfigurasi; selama belum dikonfigurasi, opsi online disembunyikan di UI dan ditolak backend.

- **Deskripsi:** selain membayar langsung, pelanggan dapat memilih pembayaran online melalui Midtrans Snap saat checkout. Di dalam Snap sandbox, pelanggan membayar memakai **QRIS** atau **Virtual Account (VA) bank** yang tersedia di sandbox. Ratis tetap mencatat pesanan, tetapi status pembayaran dikelola melalui transaksi Midtrans dan webhook.
- **Metode pembayaran:** `Tunai` (manual, bayar langsung di toko, **hanya untuk `ambil`**), `Transfer Bank` (manual di muka ke rekening toko, untuk `ambil`/`antar`), dan `Online` (Midtrans Snap sandbox: QRIS dan VA bank). Kombinasi `antar` + `Tunai` (COD) tidak tersedia sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan. Opsi `Online` disembunyikan di UI dan ditolak 400 bila `MIDTRANS_SERVER_KEY` belum dikonfigurasi. Pengunjung tanpa login tidak dapat memilih metode apa pun karena checkout wajib login (dan akun Google wajib HP terverifikasi).
- **Alur sukses:** pelanggan memilih `Online` → backend membuat pesanan `pending` dengan `paymentStatus = menunggu` lalu membuat transaksi Snap dengan `order_id` unik (mis. `RTS-YYYYMMDD-XXXX`), `gross_amount` = total pesanan dari server, `customer_details`, dan `item_details` → backend menyimpan `payments` → mengembalikan `snapToken`/`redirectUrl` → pelanggan memilih QRIS atau VA bank dan membayar di popup/redirect Midtrans → webhook Midtrans masuk → backend memverifikasi signature dan mengubah `paymentStatus` secara idempoten → pelanggan menerima notifikasi.
- **Pemetaan status Midtrans:** `pending` → `menunggu`; `capture`/`settlement` (fraud `accept`) → `dibayar`; `deny`/`cancel` → `gagal`; `expire` → `expired`; `refund`/`partial_refund` → `refund`; fraud `challenge` → `menunggu` (perlu review manual di dashboard Midtrans).
- **Penting:** pembayaran **tidak mengubah status pesanan** (`pending`/`diproses`/`selesai`/`dibatalkan`). Status pesanan tetap dikendalikan pemilik/staf, kecuali konfirmasi diterima pembeli untuk `antar` (P8). Pembayaran hanya mengubah `paymentStatus`.
- **Kedaluwarsa 24 jam (online):** pesanan `Online` yang masih `pending` dan `paymentStatus`-nya belum `dibayar` setelah 24 jam sejak pesanan dibuat **otomatis dibatalkan oleh sistem** (`dibatalkan`, riwayat beraktor sistem), stok dikembalikan tepat satu kali, transaksi Midtrans yang masih aktif di-expire/cancel, dan pelanggan + toko menerima notifikasi. Toko tidak memproses pesanan online sebelum lunas. Pada pembayaran manual tidak ada auto-batal 24 jam dan tidak ada unggah bukti transfer; toko menandai lunas lewat tombol **"Tandai Dibayar"** di panel toko (PRD pemilik) setelah tunai diterima di kasir (khusus `ambil`) atau transfer masuk terverifikasi di mutasi rekening toko.
- **Alur gagal:** nominal tidak cocok 400; pesanan bukan milik pelanggan 403/404; pesanan sudah final (`selesai`/`dibatalkan`) 409; kombinasi `antar`+`Tunai` 400; Midtrans belum dikonfigurasi 400; webhook dengan signature salah 401; webhook duplikat tidak mengubah apa pun (200 idempoten).
- **Kasus tepi:** pelanggan menutup popup sebelum membayar (pesanan tetap `pending`, `paymentStatus = menunggu`, dengan batas 24 jam; bisa membuka ulang, membayar selama batas belum lewat, atau membatalkan pesanan); transaksi `expired` sebelum 24 jam lalu pelanggan memilih online lagi (transaksi baru dibuat dengan `order_id` berbeda); pesanan dibatalkan sebelum dibayar → transaksi Midtrans di-expire/cancel; pesanan dibatalkan/refund setelah dibayar → refund manual lewat dashboard Midtrans sandbox, di luar sistem.
- **Keamanan:** `serverKey` hanya di environment variable; webhook publik tanpa JWT tetapi wajib memverifikasi `signature_key = SHA512(order_id + status_code + gross_amount + serverKey)`; nominal dan `order_id` tidak dipercaya dari klien; idempotensi berdasarkan `transaction_id`/status; secret tidak pernah dikirim ke frontend.
- **Data tersimpan:** tabel `payments` (lihat bagian 12) mencatat provider, `orderId`, `midtransOrderId`, `snapToken`, `transactionId`, metode, status, nominal, waktu bayar/kedaluwarsa, dan payload webhook terakhir untuk audit.

### P17 Chat pelanggan–pemilik dengan moderasi privasi — wajib login (target revisi 2.2)

> **Status:** UI frontend (`/pelanggan/chat`) dan backend dasar (`/customer/chat/...`, `/owner/chat/...`) sudah ada. Yang belum ada adalah moderasi otomatis berbasis AI (termasuk tampilan bubble gagal kirim) dan larangan lampiran. PRD ini menetapkan aturan targetnya.

- **Deskripsi:** chat berbasis **teks saja** antara pelanggan dan pemilik toko (staf tidak ikut membalas pada versi ini). Tujuan utamanya komunikasi seputar pesanan/produk, bukan bertukar kontak pribadi. Berlaku dua arah (pelanggan dan pemilik) dan dapat dibuka dari halaman toko, produk, atau pesanan. **Akses chat wajib login:** halaman `/pelanggan/chat` dan seluruh endpoint `/customer/chat/...` hanya dapat dibuka dengan token role `CUSTOMER` (akun Google tanpa HP terverifikasi diarahkan verifikasi HP dulu); pengunjung tanpa login yang menekan tombol chat atau membuka rute chat dialihkan ke `/masuk?next=/pelanggan/chat` (atau kembali ke halaman asal), dan panggilan API tanpa token ditolak 401. Pesan chat masuk baru memicu notifikasi in-app untuk penerima (P10).
- **Moderasi otomatis AI (real-time):** setiap pesan yang dikirim dipindai moderasi otomatis berbasis AI sebelum disimpan/diteruskan (mengadaptasi pola keamanan marketplace), dengan deteksi pola kontak pribadi dan daftar kata kasar sebagai jaring pengaman atas normalisasi teks (huruf kecil, hapus spasi/tanda baca/karakter nol-lebar, leetspeak, ejaan tersamar seperti `nol delapan`, `zero eight`). Bila layanan AI tidak tersedia, deteksi pola tetap berjalan; pesan yang tidak dapat dipastikan aman ditahan tidak terkirim.
- **Larangan kontak pribadi:** pesan yang berisi nomor telepon/WhatsApp, tautan kontak pribadi, atau ajakan menghubungi di luar Ratis **diblokir** sebelum disimpan. Pesan yang diblokir tidak dibuat sebagai `ChatMessage`, tidak masuk riwayat percakapan server, tidak menambah unread lawan bicara, dan tidak pernah sampai ke kotak masuk penerima.
- **Indikator gagal kirim di layar pengirim:** pesan yang diblokir tetap terlihat **di sesi pengirim saja** sebagai bubble berstatus gagal kirim (mirip tampilan saat tidak ada koneksi), dilengkapi **ikon tanda seru merah di sudut kanan bawah bubble**. Bubble gagal ini bersifat lokal/sementara di perangkat pengirim — tidak tersimpan sebagai riwayat server dan hilang saat percakapan dimuat ulang dari server — sehingga pengirim dapat melihat dan memperbaiki pesannya lalu mengirim ulang sebagai pesan baru.
- **Kotak peringatan sistem:** tepat di bawah bubble yang diblokir, UI menampilkan **kotak pemberitahuan kuning dari sistem** yang menjelaskan pesan diblokir otomatis, misalnya: "Pesan diblokir otomatis demi keamanan dan perlindungan data pribadi. Dilarang membagikan nomor telepon/WhatsApp atau kontak pribadi di chat; transaksi dan komunikasi dilakukan melalui Ratis." Respons API untuk percobaan ini adalah 400 dengan kode `CHAT_CONTACT_BLOCKED` (kontak), `CHAT_ABUSE_BLOCKED` (kata kasar/pelecehan), atau `CHAT_ATTACHMENT_NOT_ALLOWED` (lampiran), tanpa meneruskan isi pesan ke lawan bicara. Selain itu, UI menampilkan banner peringatan satu kali per percakapan: "Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar. Pelanggaran dapat menyebabkan pembatasan akun."
- **Larangan pelecehan dan ujaran kasar:** kata kasar, ancaman, pelecehan, dan konten seksual diblokir/ditandai menggunakan daftar kata (bahasa Indonesia + Inggris) dengan normalisasi (leetspeak, spasi, tanda baca). Pesan diblokir dengan kode `CHAT_ABUSE_BLOCKED` dan pesan sistem yang jelas.
- **Larangan lampiran:** chat hanya menerima `body` teks (1–1000 karakter). Gambar, video, suara, dokumen, stiker, dan tautan unduhan **tidak didukung**: field lampiran ditolak 400 (`CHAT_ATTACHMENT_NOT_ALLOWED`) dan tombol lampiran tidak ditampilkan di UI.
- **Pencatatan pelanggaran:** setiap percobaan pelanggaran dicatat di tabel `chat_moderation_logs` (type `contact`/`abuse`/`attachment`, pelaku, percakapan, potongan pesan yang disamarkan, waktu) untuk audit internal. Data ini tidak ditampilkan ke pengguna lain.
- **Rate limit:** maksimal 20 pesan per menit per pengguna; melebihi batas → 429.
- **Privasi:** admin tidak membaca isi chat secara rutin; akses hanya untuk audit pelanggaran atau laporan penyalahgunaan (Could). Pesan yang diblokir tidak disimpan sebagai `ChatMessage`.
- **Alur sukses:** pelanggan yang sudah login membuka chat dari halaman toko/produk/pesanan → bila belum login, sistem mengarahkan ke `/masuk?next=...` dan setelah login kembali ke chat → percakapan dibuat/dimuat → kirim teks normal lolos moderasi AI → pesan tersimpan, `lastMessageAt` diperbarui, unread count lawan bicara bertambah, dan penerima menerima notifikasi chat masuk → pemilik membalas dengan aturan yang sama (bubble gagal dan kotak kuning berlaku dua arah di layar pengirim).
- **Alur gagal:** tanpa token 401 (UI mengalihkan ke login); percakapan milik pengguna lain 403/404; pesan kosong atau >1000 karakter 400; pelanggaran kontak/abuse/lampiran 400 dengan kode masing-masing dan bubble-nya tampil gagal kirim di pengirim (lihat indikator di atas); melebihi rate limit 429.
- **Kasus tepi:** pesan yang mengandung nomor tetapi jelas bukan kontak (mis. kode pesanan `RTS-...`, angka stok) tidak boleh salah blokir — validasi harus membedakan pola nomor telepon dari kode pesanan; pesan yang diblokir tetap dihitung untuk rate limit; percakapan dengan toko `nonaktif` tetap dapat dibaca tetapi tidak ada transaksi baru; pengguna yang membuka chat lalu tokennya kedaluwarsa diarahkan ke login dengan `next` kembali ke chat.

### P18 Rating dan ulasan produk + media Cloudinary

- **Deskripsi:** setiap produk menampilkan **rating agregat** (rata-rata bintang satu desimal, mis. `4.9`, beserta jumlah ulasan) dan **daftar ulasan** dari pelanggan lain dengan **nama pengulas tersamar** (mis. "Budi S."). Rating dan ulasan dapat **dibaca publik tanpa login**. Pelanggan yang sudah login dan pernah membeli produk tersebut pada pesanan berstatus `selesai` dapat memberi **rating 1–5**, teks ulasan opsional, dan media **gambar/video** yang disimpan di **Cloudinary**. Balasan pemilik atas ulasan masuk fase berikutnya (bukan v2.3).
- **Syarat menulis:** role `CUSTOMER` yang login (akun Google wajib HP terverifikasi); ulasan terikat pada satu item pesanan miliknya (`orderItemId`) yang produknya sama dan status pesanannya `selesai` — untuk `antar`, `selesai` tercapai setelah pembeli menekan "Pesanan diterima"; untuk `ambil`, setelah toko menandai serah-terima selesai. Satu ulasan aktif per item pesanan; percobaan duplikat 409. Pengunjung tanpa login, pelanggan yang belum membeli produk itu, atau pesanan yang belum `selesai` ditolak (401 pada UI diarahkan ke login; 403/404/409 pada API sesuai kasus).
- **Input:** `rating` wajib bilangan bulat 1–5; `comment` opsional, maksimal 1000 karakter setelah trim; `media` opsional, maksimal 6 berkas per ulasan, campuran gambar dan video.
- **Rating agregat:** backend menghitung ulang dari ulasan berstatus `published` dalam transaksi yang sama dengan penambahan/penghapusan/penyembunyian ulasan, lalu menyimpan cache `products.ratingAvg` dan `products.ratingCount`. Tampilan memakai rata-rata **satu desimal** (pembulatan standar, mis. 4.85 → `4.9`). Bila belum ada ulasan, produk menampilkan "Belum ada penilaian" (bukan `0.0`). Ulasan `hidden`/`deleted` tidak dihitung.
- **Media (Cloudinary):** hanya **gambar** (JPG/JPEG/PNG/WebP, maks 10 MB per berkas) dan **video** (MP4/MOV/WebM, maks 50 MB per berkas dan durasi maks 60 detik); maks **2 video** dan maks **6 berkas total** per ulasan. Dokumen, arsip, executable, audio, dan format lain ditolak 400 berkode `REVIEW_MEDIA_NOT_ALLOWED` di frontend maupun backend. Unggahan memakai **signed upload**: frontend meminta signature dari backend (`POST /me/reviews/media/sign`), mengunggah langsung ke Cloudinary, lalu mengirim `publicId`, `resourceType`, `format`, `bytes`, `duration`, dan metadata tampilan ke backend. `api_secret` hanya di environment backend dan tidak pernah dikirim ke frontend. Backend memvalidasi ulang `resourceType ∈ {image, video}`, format, ukuran, durasi video, jumlah video/total, folder `ratis/reviews`, dan bahwa `secureUrl` berasal dari cloud yang dikonfigurasi sebelum menyimpan baris `review_media`; nilai dari klien tidak dipercaya mentah-mentah. Bila Cloudinary belum dikonfigurasi, pemilih media dimatikan di UI dan ulasan rating/teks tetap dapat dikirim tanpa media.
- **Moderasi AI sebelum tayang:** teks ulasan dipindai moderasi otomatis berbasis AI secara real-time sebelum disimpan sebagai ulasan terbit (deteksi pola kontak pribadi dan daftar kata kasar sebagai jaring pengaman). Ulasan yang terdeteksi mengandung kontak pribadi (mis. nomor WA) atau kata kasar **ditahan/gagal tayang**: tidak disimpan sebagai `published`, tidak dihitung ke rating, dan penulis menerima respons 400 berkode `REVIEW_MODERATION_BLOCKED` sehingga form menampilkan **kotak peringatan kuning** berisi alasan penolakan umum (kategori kontak pribadi/kata kasar) agar penulis memperbaiki teks lalu mengirim ulang dari form yang sama. Percobaan yang ditahan dicatat untuk audit internal.
- **Alur sukses:** pelanggan membuka detail pesanan `selesai` → menekan "Beri ulasan" pada item → memilih bintang, menulis teks opsional, memilih gambar/video → frontend mengunggah media ke Cloudinary (progress tampil) → backend memvalidasi syarat, menjalankan moderasi AI, menyimpan ulasan + media dan menghitung ulang rating dalam satu transaksi → ulasan tampil publik di halaman produk dengan nama tersamar dan pemilik toko menerima notifikasi ulasan baru → rating produk berubah pada kartu produk/halaman toko/detail.
- **Tanpa edit — hapus dan tambah saja:** ulasan yang sudah terbit **tidak dapat diedit**. Penulis hanya dapat **menghapus** ulasannya sendiri (dialog konfirmasi), yang menghitung ulang rating, memanggil Cloudinary Destroy dari backend untuk media ulasan itu, dan setelah penghapusan selesai penulis boleh menambah ulasan baru untuk item yang sama. Pemilik/staf **tidak dapat** mengubah atau menghapus ulasan pelanggan dan tidak dapat membalas pada versi ini; admin dapat menyembunyikan ulasan yang melanggar (`status = hidden`) sehingga tidak tampil dan tidak dihitung. Bila create gagal setelah unggahan selesai (termasuk karena moderasi), backend berupaya membersihkan aset yatim (orphan) yang tidak dipakai ulang pada percobaan berikutnya.
- **Laporkan ulasan:** pengguna yang sudah login dapat menekan tombol **"Laporkan"** pada ulasan terbit (alasan: kontak pribadi, kata kasar/pelecehan, spam, lainnya), tercatat satu laporan per pengguna per ulasan; admin menindaklanjuti dan dapat menyembunyikan ulasan. Penulis menerima notifikasi bila ulasannya disembunyikan admin.
- **Alur gagal:** rating di luar 1–5 atau teks >1000 karakter 400; item bukan milik pelanggan/pesanan belum `selesai` 403/404/409; ulasan aktif duplikat 409; teks terlarang menurut moderasi AI 400 `REVIEW_MODERATION_BLOCKED` dengan peringatan kuning; media bukan gambar/video, melebihi ukuran/durasi/jumlah, atau `publicId` tidak valid 400; unggahan Cloudinary gagal menampilkan error dan isian form tidak hilang.
- **Kasus tepi:** produk yang kemudian diedit/di-nonaktifkan toko tetap menampilkan nama snapshot pada pesanan, tetapi ulasan hanya tampil selama produk tampil publik; ulasan yang disembunyikan admin tetap dapat dilihat penulisnya di detail pesanan dengan label "disembunyikan"; nama tersamar diturunkan dari nama akun saat dibaca (nama depan + inisial nama belakang bila ada), sedangkan nama lengkap tetap tersimpan internal untuk snapshot pesanan; ringkasan rating dihitung dari cache produk yang diperbarui dalam transaksi, bukan dari hitungan klien.
- **Kondisi implementasi:** belum tersedia (target 2.2–2.3, B11/F13). Perlu migrasi `product_reviews`, `review_media`, dan `review_reports`, endpoint ulasan publik dan milik pelanggan (tambah/hapus tanpa edit), endpoint signature Cloudinary, layanan/env moderasi AI, serta env `CLOUDINARY_*`. Penyimpanan foto produk/toko yang sudah ada tidak berubah.

### P19 Login via Google

> **Revisi implementasi 14 Des 2026 (keputusan tim — mengoverride alur "login Google pertama membuat akun" di bawah):** Register email maupun Google **wajib verifikasi OTP nomor HP sebelum akun `CUSTOMER` dibuat** (data pendaftaran ditahan di `PendingCustomerRegistration`; akun `User` dibuat hanya setelah OTP benar). **Login Google hanya untuk akun yang sudah pernah register via Google** (`googleSub` tersimpan); akun Google yang belum terdaftar **ditolak 403 `GOOGLE_NOT_REGISTERED`** dan diarahkan ke `/daftar`, tidak dibuatkan akun otomatis. Email Google yang sudah terdaftar dengan password **tidak** ditautkan otomatis (ditolak, diarahkan login email). Endpoint terimplementasi: `POST /auth/customer/register/email/start`, `POST /auth/customer/register/google/start`, `POST /auth/customer/register/resend-otp`, `POST /auth/customer/register/verify-otp`, `POST /auth/customer/login`, `POST /auth/customer/google/login`. OTP dikirim via WhatsApp **Fonnte** (`FONNTE_TOKEN`); mode demo lokal `OTP_DEV_EXPOSE_CODE=true` hanya untuk pengembangan. Bagian P19 di bawah dipertahankan sebagai rujukan awal dan **tidak berlaku** sepanjang bertentangan dengan catatan ini.

- **Deskripsi:** pelanggan dapat masuk atau mendaftar memakai akun Google dari halaman bersama `/masuk` dan halaman `/daftar`, tanpa mengisi form email/password. Setelah autentikasi Google berhasil, backend menerbitkan JWT Ratis yang sama seperti login biasa (berlaku 8 jam).
- **Input:** kredensial ID token Google dari frontend (`credential`/`idToken`). Nama, email, `subject`, dan status verifikasi email **tidak pernah** dipercaya dari frontend; backend memverifikasi ID token di server (audience `GOOGLE_CLIENT_ID`, issuer Google, masa berlaku, dan `email_verified = true`).
- **Alur sukses (pengguna baru):** backend membuat akun role `CUSTOMER` dengan nama dan email dari profil Google terverifikasi, `googleSubject` unik, `authProvider = google`, `isActive = true`, `passwordHash` kosong, `phone` kosong, dan `phoneVerifiedAt` kosong; frontend menerima JWT lalu diarahkan ke `next` atau `/`. Karena nomor HP kosong, pelanggan diarahkan melengkapi **verifikasi nomor HP (OTP)** sebelum menyelesaikan transaksi (checkout/chat/ulasan) — pengunjung/pengguna ini tetap dapat melihat halaman publik dan keranjang lokal.
- **Alur sukses (pengguna lama):** bila email Google yang terverifikasi sudah terdaftar sebagai pelanggan dengan password lokal, akun **ditautkan** (tidak dibuat duplikat) dan pelanggan masuk seperti biasa, selanjutnya dapat masuk dengan Google maupun password. Bila email yang sama sudah terdaftar sebagai pemilik/staf/admin, login diarahkan ke area role-nya masing-masing (halaman `/masuk` adalah halaman bersama) dan tidak membuat akun pelanggan baru. Gerbang verifikasi HP hanya berlaku untuk akun Google yang nomor HP-nya kosong/belum terverifikasi; akun lama yang sudah memiliki nomor HP dari registrasi password tidak digerbang ulang.
- **Verifikasi nomor HP (OTP):** pelanggan mengirim nomor HP Indonesia yang valid (8–20 karakter, boleh diawali `+62`) ke endpoint permintaan OTP; backend menyimpan kode 6 digit ter-hash dengan kedaluwarsa 5 menit dan jumlah percobaan terbatas, lalu mengirimnya via **WhatsApp OTP** (SMS sebagai fallback) melalui provider yang dikonfigurasi tim lewat environment. Setelah kode benar, backend menyimpan `phone` dan `phoneVerifiedAt`, menandai tantangan OTP terpakai, dan membuka kembali akses transaksi; frontend diarahkan ke `next` semula. Kode salah/kedaluwarsa/terlalu banyak percobaan ditolak 400/429 dengan pesan jelas, dan nomor yang sudah tertaut akun lain ditolak 409. Mengganti nomor HP kemudian wajib verifikasi OTP atas nomor baru.
- **Alur gagal:** ID token tidak valid/kedaluwarsa/audience salah 401; email Google belum terverifikasi 401; akun nonaktif 403; Google tidak dikonfigurasi (`GOOGLE_CLIENT_ID` kosong) tombol tidak ditampilkan/ditolak 400; transaksi oleh akun Google tanpa HP terverifikasi 403 berkode `PHONE_VERIFICATION_REQUIRED`.
- **Kasus tepi:** email tidak dapat menjadi dua akun (unik); satu `googleSubject` hanya tertaut pada satu akun; pemutusan/mengganti akun Google tidak didukung pada versi ini; akun Google-only tidak dapat memakai login password dan halaman ganti kata sandi menampilkan keterangan login via Google (P12); nama/email yang berubah di Google tidak otomatis menimpa profil Ratis; pengguna dapat menunda verifikasi HP dan tetap memakai halaman publik/keranjang lokal, tetapi tombol checkout/chat/ulasan mengarahkannya ke halaman verifikasi HP dengan `next` yang sama.
- **Kondisi implementasi:** belum tersedia (target 2.2–2.3, B10/F12). Perlu kolom `googleSubject`/`authProvider`, `passwordHash` nullable, dan `phoneVerifiedAt` pada `users`, tabel tantangan OTP, endpoint `POST /auth/google`, `POST /auth/me/phone/request-otp`, dan `POST /auth/me/phone/verify-otp`, env `GOOGLE_CLIENT_ID` dan kredensial provider OTP, serta tombol Google di `/masuk` dan `/daftar` dan halaman verifikasi HP (9.17).

### P20 Flash Sale

> **Ditambahkan 14 Des 2026 dari riset referensi pasar (pola Flash Sale Shopee).** Fitur ini merevisi pengecualian "promo/voucher" di 4.2: yang masuk lingkup adalah **potongan harga langsung dari toko** pada periode Flash Sale — bukan voucher/kupon platform dan bukan banner iklan. Teks pendukung di UI bersifat informatif (harga coret adalah harga normal; harga Flash Sale adalah harga setelah dipotong diskon oleh toko).

- **Deskripsi:** bagian khusus di beranda `/`, tepat setelah "Belanja per Kategori", menampilkan produk yang sedang Flash Sale dari toko aktif. Kartu produk bentuknya sama dengan kartu "Produk Pilihan", dengan perbedaan harga dan badge.
- **Data:** produk memiliki `discountPercent` (persen diskon, 1–99) untuk periode Flash Sale. Harga coret yang ditampilkan adalah harga normal produk (`price`); harga Flash Sale = `price × (100 − discountPercent) / 100`, dibulatkan ke ratusan rupiah terdekat. Produk stok habis atau tanpa `discountPercent` tidak tampil di bagian ini.
- **Tampilan kartu:** badge stok pada foto digantikan badge karcis diskon (ikon tiket `TicketPercent` + teks "Diskon X%") di posisi yang sama; harga normal tampil tercoret kecil di atas harga Flash Sale yang menonjol.
- **Halaman detail produk (9.5):** produk Flash Sale menampilkan pola yang sama — badge karcis diskon pada foto galeri menggantikan badge stok, harga Flash Sale tampil besar berwarna aksen diskon dengan harga normal tercoret di sebelahnya dan badge "Diskon X%", ditambah keterangan hemat; sticky bar ponsel menampilkan harga diskon (dengan harga coret kecil). Rumus harga dihitung dari satu sumber yang sama dengan kartu produk agar tidak pernah berbeda angka.
- **Countdown:** header bagian menampilkan sisa waktu menuju akhir hari (23:59:59) dalam format jam:menit:detik yang berjalan tiap detik. Setelah periode berakhir, produk kembali seperti kartu normal (harga normal, badge stok) sampai toko mengaktifkan Flash Sale berikutnya.
- **Kasus tepi:** `discountPercent` di luar 1–99 atau harga hasil diskon tidak valid membuat produk tidak ditampilkan sebagai Flash Sale; diskon tidak mengubah harga snapshot pada pesanan yang sudah dibuat.
- **Kondisi implementasi:** UI demo di beranda pelanggan sudah tersedia (data demo `discountPercent` pada kartu produk). Backend menjadi pekerjaan lanjutan: field harga diskon pada produk (mis. `discountPercent`/`flashSaleEndsAt`) dan penetapan harga server-side — **harga yang dikenakan saat checkout wajib sama dengan harga Flash Sale yang ditampilkan** selama periode aktif, tidak boleh kembali ke harga normal secara diam-diam.

## 7. Aturan bisnis dan status

### 7.1 Aturan bisnis

1. Satu akun pelanggan memiliki email unik; email disimpan huruf kecil; password disimpan hash bcrypt; tidak ada verifikasi email pada versi ini. Pengecualian akun Google-only (P19): identitas berasal dari ID token Google terverifikasi, `passwordHash` dan nomor HP boleh kosong.
2. Seluruh pengguna dapat menelusuri toko, produk, rating, dan ulasan tanpa login dan boleh menyimpan produk di keranjang lokal perangkatnya. Login wajib untuk menyelesaikan transaksi: checkout, membuat pesanan, membatalkan pesanan, melihat riwayat pesanan, notifikasi, profil, chat, dan menulis ulasan. Akun Google tanpa nomor HP terverifikasi wajib verifikasi HP sebelum transaksi.
3. `customerId` **selalu diambil dari token**, bukan dari input klien; tidak ada `customerId` yang diterima dari request.
4. Pelanggan hanya dapat melihat, mengubah, membatalkan, dan menandai dibaca data **miliknya sendiri**; akses data pelanggan lain 403 atau 404. `shopId` untuk penyaringan tidak dipercaya dari klien untuk data pribadi.
5. Hanya toko berstatus `aktif` yang tampil di storefront dan menerima pesanan; toko `pending`, `ditolak`, `nonaktif` tidak tampil dan tidak menerima pesanan baru (409).
6. Hanya produk `isActive` yang dapat dipesan; produk nonaktif atau tidak ditemukan 400; stok harus mencukupi saat pesanan dibuat; stok tidak boleh negatif; produk wajib berasal dari toko yang dipesan.
7. Jumlah per produk bilangan bulat 1 sampai 99; minimal satu produk; satu pesanan satu toko; jumlah duplikat produk digabung; keranjang multi-toko menjadi pesanan terpisah per toko.
8. Total pesanan dihitung server-side; nominal bilangan bulat rupiah; harga produk disnapshot saat pesanan dibuat; perubahan harga produk tidak mengubah pesanan lama; total <= 0 ditolak.
9. Stok dikurangi tepat satu kali saat pesanan dibuat (`pending`), bukan saat diproses; dikembalikan tepat satu kali saat `dibatalkan`; tidak berubah saat `diproses`/`selesai`; perubahan stok dalam transaksi database; pembatalan ganda tidak mengembalikan stok dua kali.
10. Kode pesanan unik `RTS-YYYYMMDD-XXXX`; `customerName` dan `customerPhone` disnapshot saat pesanan dibuat; `customerPhone` nullable.
11. Pembayaran manual dilakukan di luar sistem langsung dengan toko (`Tunai` khusus `ambil`/`Transfer Bank` di muka) tanpa unggah bukti transfer di Ratis; toko menandai lunas lewat tombol "Tandai Dibayar" di panel toko. Pembayaran online memakai Midtrans sandbox satu akun individu tim sebagai payment gateway (P16). Ratis hanya mencatat `paymentMethod`/`paymentStatus` dan tidak menahan dana; pembatalan pelanggan tidak membuat pemasukan; status `selesai` yang membuat satu pemasukan otomatis untuk toko (wewenang backend, tidak terlihat pelanggan).
12. **Pembatalan pelanggan hanya selagi `pending`.** Setelah `diproses`, pelanggan tidak bisa membatalkan; `selesai` dan `dibatalkan` final. Alasan pembatalan **tidak wajib** untuk pelanggan (wajib untuk pemilik/staf), maksimal 300 karakter; pembatalan mencatat pelaku, waktu, dan `cancelReason`.
13. Transisi status pesanan hanya yang tercantum bagian 7.2; transisi lain 409; pelanggan hanya boleh memicu `pending -> dibatalkan` untuk pesanannya sendiri dan, khusus `antar`, `diproses -> selesai` lewat konfirmasi "Pesanan diterima"; pelanggan tidak bisa memicu `pending -> diproses`, `diproses -> selesai` untuk `ambil`, atau `diproses -> dibatalkan`.
14. Pembatalan oleh toko dengan alasan wajib 10 sampai 300 karakter (aturan pemilik/staf) memberi pelanggan status `dibatalkan` + alasan; pelanggan menerima notifikasi.
15. Kontak pribadi pelanggan (email, nomor HP) tidak ditampilkan ke publik; pemilik dan staf toko hanya melihat nama + nomor HP pelanggan untuk pesanan tokonya; admin hanya melihat nama; alamat pengiriman hanya pada pesanan yang dibuat (dan tidak disertakan ekspor publik).
16. Notifikasi pesanan hanya di dalam aplikasi; tidak ada email/WhatsApp otomatis untuk notifikasi pesanan (OTP WhatsApp hanya dipakai untuk verifikasi nomor HP pada P19); notifikasi pelanggan terkait pesanannya sendiri dan chat masuknya.
17. Semua endpoint pelanggan memerlukan role `CUSTOMER` dan token valid; `isActive` diperiksa pada setiap permintaan; endpoint publik storefront tidak memerlukan token; token pelanggan tidak bisa mengakses endpoint admin/owner/staff (403); rate limit login 10 percobaan per menit per alamat IP; token JWT berlaku 8 jam.
18. Semua nominal rupiah tanpa desimal; semua waktu disimpan UTC dan ditampilkan WIB; input divalidasi DTO `whitelist` + `forbidNonWhitelisted`; secret hanya di environment variable.
19. Pesanan bersifat append-only untuk pelanggan: pelanggan tidak bisa mengubah item, harga, total, atau menghapus pesanan; riwayat status dan item snapshot tidak bisa diubah pelanggan.
20. Pembayaran online via Midtrans sandbox satu akun individu tim (P16) termasuk target revisi 2.2–2.3 sebagai uji coba integrasi di role pelanggan; tidak ada pengembalian dana otomatis, promo, komisi, pengiriman otomatis, onboarding Midtrans per toko, atau settlement production ke tiap toko. Pembayaran manual tetap tersedia sebagai pilihan yang sah di samping pembayaran online.
21. **Pembayaran online:** transaksi Midtrans dibuat server-side dengan nominal dari total pesanan (bukan dari klien); `order_id` unik dan tidak dapat dipakai ulang; status pembayaran hanya berubah melalui webhook Midtrans yang signature-nya valid; webhook bersifat idempoten. Pesanan `Online` yang masih `pending` dan belum dibayar setelah 24 jam otomatis dibatalkan oleh sistem dengan stok dikembalikan tepat satu kali.
22. **Pembayaran tidak mengubah status pesanan.** `paymentStatus` (`belum`, `menunggu`, `dibayar`, `gagal`, `expired`, `refund`) terpisah dari `status` pesanan. Pembatalan pesanan oleh pelanggan hanya boleh selagi `pending`; transaksi online yang belum dibayar di-expire/cancel, transaksi yang sudah dibayar direfund manual di dashboard Midtrans.
23. **Kredensial Midtrans rahasia.** `MIDTRANS_SERVER_KEY` hanya di backend/environment; webhook tidak memakai JWT tetapi wajib verifikasi signature; opsi pembayaran online disembunyikan bila konfigurasi tidak lengkap.
24. **Chat hanya teks.** Tidak ada gambar, video, suara, dokumen, atau stiker; field lampiran ditolak 400 dan tombol lampiran tidak ditampilkan.
25. **Kontak pribadi diblokir.** Nomor telepon/WhatsApp atau ajakan menghubungi di luar Ratis diblokir sebelum disimpan; pesan yang diblokir tidak masuk riwayat server dan tidak sampai ke penerima, tetapi tetap terlihat di sesi pengirim sebagai bubble gagal kirim dengan ikon seru merah dan kotak peringatan kuning di bawahnya.
26. **Pelecehan diblokir.** Kata kasar, ancaman, pelecehan, dan konten seksual diblokir/ditandai; pelanggaran dicatat untuk audit. Pesan yang diblokir tidak diteruskan ke lawan bicara.
27. **Moderasi berlaku dua arah dan tidak diskriminatif.** Aturan yang sama berlaku untuk pelanggan dan pemilik; pelanggaran berulang dapat menyebabkan pembatasan fitur chat (kebijakan tim). Moderasi chat dan ulasan memakai pemindaian otomatis berbasis AI real-time dengan deteksi pola kontak pribadi dan daftar kata kasar sebagai jaring pengaman.
28. **Tamu melihat dan menyimpan keranjang lokal saja.** Pengunjung tanpa login dapat membuka storefront, toko, detail produk, ringkasan rating, ulasan publik, dan keranjang lokal, tetapi tidak dapat checkout, membuka/mengirim chat, atau menulis ulasan; percobaan tersebut diarahkan ke login dengan `next` kembali ke halaman asal.
29. **Chat wajib login dan hanya dengan pemilik.** Halaman dan endpoint chat pelanggan hanya untuk token `CUSTOMER` yang valid (akun Google wajib HP terverifikasi); tanpa token ditolak 401 dan UI diarahkan ke `/masuk?next=...`. Staf tidak membalas chat pada versi ini.
30. **Login via Google hanya dari token terverifikasi.** Nama/email/subject tidak dipercaya dari frontend; backend memverifikasi signature, audience, masa berlaku, dan `email_verified`. Akun baru menjadi `CUSTOMER`; email yang sudah ada ditautkan tanpa duplikat; nomor HP dilengkapi dan diverifikasi (OTP) setelah login sebelum transaksi.
31. **Ulasan hanya dari pembelian selesai.** Satu ulasan aktif per item pesanan milik pelanggan sendiri yang berstatus `selesai` (untuk `antar`, sesudah pembeli konfirmasi diterima); rating bilangan bulat 1–5; teks opsional maks 1000 karakter. Ulasan terbit tidak dapat diedit — penulis hanya dapat menghapus lalu menulis baru.
32. **Rating agregat terhitung server.** `ratingAvg`/`ratingCount` produk hanya dihitung dari ulasan `published` dan dihitung ulang dalam transaksi yang sama dengan penambahan/penghapusan/penyembunyian ulasan; tampilan satu desimal; ulasan `hidden`/`deleted` tidak dihitung. Nama pengulas tampil tersamar (nama depan + inisial).
33. **Media ulasan hanya gambar/video di Cloudinary.** Unggahan signed-upload dari backend; hanya format gambar (JPG/JPEG/PNG/WebP ≤10 MB) dan video (MP4/MOV/WebM ≤50 MB, durasi ≤60 detik), maks 2 video dan 6 berkas per ulasan; format lain ditolak. `cloudinary_api_secret` hanya di backend; aset ulasan yang dihapus di-destroy dari backend. Bila Cloudinary belum dikonfigurasi, media dimatikan dan ulasan teks tetap dapat dikirim.
34. **Pemilik tidak mengubah ulasan pelanggan.** Pemilik/staf hanya membaca ulasan produk tokonya dan belum dapat membalas pada versi ini; penulis hanya dapat menghapus ulasannya sendiri; admin dapat menyembunyikan ulasan yang melanggar. Pengguna login dapat melaporkan ulasan terbit.
35. **Kunci kombinasi fulfillment × pembayaran.** `Tunai` hanya untuk `ambil`; `antar` wajib bayar di muka (`Transfer Bank` manual atau `Online`); kombinasi `antar`+`Tunai` (COD) ditolak sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan pada fase berikutnya.
36. **Pembayaran manual ditandai toko.** Tidak ada unggah bukti transfer; `paymentStatus` manual berubah `belum -> dibayar` hanya lewat tombol "Tandai Dibayar" oleh pemilik/staf di panel toko setelah tunai diterima di kasir atau transfer masuk terverifikasi di mutasi rekening toko.
37. **Konfirmasi diterima khusus antar.** Pembeli pemilik pesanan `antar` berstatus `diproses` dapat memicu `diproses -> selesai` lewat "Pesanan diterima"; untuk `ambil`, `selesai` tetap wewenang toko saat serah-terima. Ulasan `antar` baru terbuka setelah konfirmasi ini.

### 7.2 Transisi status pesanan

| Dari | Ke | Pemicu | Syarat |
| --- | --- | --- | --- |
| (baru) | pending | **Pelanggan** menyelesaikan checkout (atau kasir pemilik, PRD pemilik) | Toko `aktif`, produk valid, stok cukup saat pesanan dibuat |
| pending | diproses | Pemilik atau staf | Tidak ada. Pesanan online yang belum lunas tidak diproses sebelum dibayar |
| pending | dibatalkan | **Pelanggan** (pesanannya sendiri), pemilik, staf, atau **sistem** | Alasan wajib untuk pemilik atau staf; **tidak wajib untuk pelanggan**; stok dikembalikan. Sistem membatalkan pesanan `Online` yang belum dibayar setelah 24 jam |
| diproses | selesai | Pemilik atau staf (untuk `ambil` saat serah-terima); **pelanggan pemilik pesanan khusus `antar`** lewat konfirmasi "Pesanan diterima" | Konfirmasi pelanggan hanya untuk pesanan `antar` miliknya sendiri |
| diproses | dibatalkan | Pemilik atau staf | Alasan wajib; stok dikembalikan |

Transisi selain yang tercantum ditolak dengan kode 409. Status `selesai` dan `dibatalkan` bersifat final. Pelanggan berada di sisi pemicu `pending -> dibatalkan` dan (khusus `antar`) `diproses -> selesai` lewat konfirmasi penerimaan.

### 7.3 Transisi status pembayaran

Status pembayaran terpisah dari status pesanan. Pembayaran manual (`Tunai` khusus `ambil`/`Transfer Bank` di muka) tetap dicatat sebagai `belum` sampai toko menandainya dibayar lewat tombol "Tandai Dibayar" di panel toko (tunai diterima di kasir atau transfer terverifikasi di mutasi rekening toko; tanpa unggah bukti di Ratis); pembayaran online mengikuti tabel berikut.

| Dari | Ke | Pemicu | Syarat |
| --- | --- | --- | --- |
| belum | menunggu | Pelanggan memilih pembayaran online | Transaksi Midtrans berhasil dibuat |
| menunggu | dibayar | Webhook Midtrans `capture`/`settlement` (fraud `accept`) | Signature valid; nominal cocok |
| menunggu | gagal | Webhook `deny`/`cancel` | Signature valid |
| menunggu | expired | Webhook `expire` | Signature valid |
| dibayar | refund | Webhook `refund`/`partial_refund` atau aksi manual di dashboard | Signature valid |
| gagal/expired | menunggu | Pelanggan membuat transaksi baru | Pesanan belum dibatalkan/selesai |

Transisi status pembayaran tidak memicu otomatis transisi status pesanan. Pesanan `dibatalkan` tidak dapat menerima pembayaran baru.

## 8. Alur utama

### 8.1 Registrasi pelanggan

1. Pelanggan membuka halaman registrasi pelanggan dan mengisi nama, email, nomor HP, password, konfirmasi password — atau menekan **"Masuk dengan Google"** (P19).
2. Registrasi email/password: sistem memvalidasi, memastikan email unik, membuat hash password, menyimpan akun role `CUSTOMER`. Google: backend memverifikasi ID token, membuat akun `CUSTOMER` baru atau menautkan akun pelanggan lama yang emailnya sama (tanpa duplikat).
3. Pelanggan menerima token, diarahkan ke `next` atau storefront, dengan pesan sukses.
4. Tidak ada verifikasi admin; akun pelanggan tidak membuat toko. Akun Google-only tidak memiliki password lokal; bila nomor HP masih kosong/belum terverifikasi, pelanggan diarahkan melengkapi **verifikasi HP via OTP** sebelum checkout/chat/ulasan (seperti pola aplikasi ojek/kurir pada umumnya).

### 8.2 Menelusuri toko dan produk (tanpa login)

1. Pengunjung (tanpa login) membuka beranda/storefront; sistem menampilkan toko `aktif`.
2. Pengunjung mencari `q`, memfilter kategori, membuka halaman toko `/toko/:slug`.
3. Pengunjung melihat katalog produk aktif, harga, stok, rating agregat, dan ulasan publik, membuka detail produk, dan boleh menyimpan produk ke keranjang lokal. Halaman publik ini tidak mengarahkan ke login.
4. Toko yang tidak `aktif` tidak tampil; slug tidak ditemukan 404. Saat pengunjung menekan checkout, chat, atau tulis ulasan, ia diarahkan ke `/masuk?next=<halaman asal>` (tambah ke keranjang tetap berhasil lokal).

### 8.3 Keranjang dan checkout per toko

1. Pengguna (termasuk tamu) menambah produk ke keranjang lokal (jumlah 1..99, cek stok); tombol Pesan sekarang juga mengisi keranjang lokal lalu menuju checkout. Keranjang dikelompokkan per toko dan dapat ditinjau/diubah.
2. Saat checkout satu toko, sistem memastikan login role `CUSTOMER` (token selalu sumber `customerId`) dan — untuk akun Google — nomor HP sudah terverifikasi; bila belum, pelanggan diarahkan login/verifikasi HP dengan `next` kembali ke checkout, dan isi keranjang lokal dipertahankan.
3. Pelanggan mengisi tujuan (`ambil`/`antar`), alamat bila `antar`, catatan, dan memilih pembayaran sesuai kunci kombinasi: `ambil` boleh tunai di toko/transfer manual/online; `antar` wajib transfer manual di muka atau online; meninjau ringkasan; mengonfirmasi.
4. Backend memvalidasi ulang harga, stok, status toko, dan kombinasi tujuan×pembayaran dalam transaksi; membuat pesanan `pending` kode `RTS-...`; mengurangi stok; mencatat riwayat + stok; memberi notifikasi toko. Bila memilih online, backend membuat transaksi Snap sandbox dan `paymentStatus` menjadi `menunggu` dengan batas bayar 24 jam.
5. Pelanggan melihat konfirmasi pesanan + instruksi pembayaran sesuai metode (tunai: bayar di kasir saat pengambilan; transfer manual: bayar di muka ke rekening toko di luar sistem; online: popup/redirect Snap QRIS/VA); grup keranjang toko itu dikosongkan.

### 8.4 Melacak pesanan

1. Pelanggan membuka Pesanan saya; melihat daftar pesanan miliknya dengan status.
2. Pelanggan membuka detail; melihat item, total, tujuan, pembayaran, riwayat status.
3. Status berubah oleh toko (`diproses` -> `selesai` untuk `ambil`, atau dibatalkan); untuk `antar` berstatus `diproses`, pelanggan menekan "Pesanan diterima" sehingga pesanan menjadi `selesai`. Pelanggan menerima notifikasi dalam aplikasi; detail menampilkan status terbaru + waktu + alasan bila `dibatalkan`. Bila `selesai`, detail menampilkan tombol "Beri ulasan" per item yang belum diulas; bila pembayaran online belum lunas, detail menampilkan tombol "Bayar sekarang" dan sisa waktu 24 jam.

### 8.5 Membatalkan pesanan pending

1. Pelanggan membuka pesanan miliknya berstatus `pending`.
2. Pelanggan menekan Batalkan, mengonfirmasi, opsional mengisi alasan.
3. Backend memeriksa status `pending` + kepemilikan dalam transaksi; mengubah `dibatalkan`; `cancelledAt` + `cancelReason`; riwayat; **mengembalikan stok tepat satu kali**; tidak membuat pemasukan; memberi notifikasi toko.
4. Status `dibatalkan` final; tombol aksi hilang.

### 8.6 Menerima notifikasi

1. Pelanggan membuat pesanan -> notifikasi konfirmasi + notifikasi toko.
2. Toko memproses/menyelesaikan/membatalkan -> notifikasi pelanggan.
3. Badge lonceng bertambah; menandai dibaca mengurangi; "Tandai semua dibaca". Pembayaran online berhasil, auto-batal karena lewat 24 jam, dan pesan chat masuk baru juga menaikkan badge.

### 8.7 Pembayaran manual dan online (Midtrans)

1. Kombinasi terkunci: `Tunai` hanya untuk `ambil` (dibayar di kasir saat pengambilan); `antar` wajib di muka (`Transfer Bank` manual atau `Online`). COD `antar` tidak tersedia sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan.
2. Pembayaran manual di luar sistem tanpa unggah bukti: `paymentStatus` tetap `belum` sampai pemilik/staf menekan **"Tandai Dibayar"** di panel toko setelah tunai diterima di kasir atau transfer masuk terverifikasi di mutasi rekening toko.
3. Dengan metode online, pelanggan membuka Snap Midtrans sandbox dari halaman konfirmasi/detail pesanan, memilih QRIS atau VA bank, dan membayar; webhook Midtrans yang signature-nya valid mengubah `paymentStatus` (mis. menjadi `dibayar`) dan pelanggan menerima notifikasi. Pembayaran online **tidak** mengubah status pesanan. Pesanan online yang belum dibayar dalam 24 jam otomatis dibatalkan sistem, stok dikembalikan, dan transaksi di-expire.
4. Pembatalan pelanggan selagi `pending`; transaksi online yang belum dibayar di-expire/cancel, yang sudah dibayar direfund manual lewat dashboard Midtrans; setelah toko `diproses`, pembatalan/pengembalian dana menjadi urusan toko di luar sistem.

### 8.8 Chat pelanggan–pemilik (wajib login)

1. Pelanggan yang sudah login menekan tombol chat dari halaman toko/produk/pesanan; pengunjung tanpa login dialihkan ke `/masuk?next=...` dan setelah login kembali ke chat. Lawan bicara adalah pemilik toko (staf tidak membalas pada versi ini).
2. Percakapan dimuat/dibuat; setiap pesan dipindai moderasi AI real-time. Pesan yang lolos tersimpan dan penerima menerima notifikasi chat masuk; pesan yang terdeteksi kontak pribadi/kata kasar/lampiran gagal terkirim — bubble-nya tetap terlihat di layar pengirim dengan ikon seru merah dan kotak kuning sistem di bawahnya, tanpa pernah sampai ke penerima.

### 8.9 Memberi rating dan ulasan produk

1. Setelah pesanan `selesai` (untuk `antar`: sesudah pembeli konfirmasi "Pesanan diterima"), pelanggan membuka detail pesanan dan menekan "Beri ulasan" pada item produk.
2. Pelanggan memilih bintang 1–5, menulis teks opsional, dan dapat melampirkan gambar/video (maks 6 berkas, maks 2 video ≤50 MB/60 detik, gambar ≤10 MB); frontend meminta signature lalu mengunggah media langsung ke Cloudinary. Bila Cloudinary belum dikonfigurasi, ulasan dikirim tanpa media.
3. Backend memvalidasi kepemilikan item, status `selesai`, rating, teks, dan media (hanya gambar/video), menjalankan moderasi AI sebelum tayang, menyimpan ulasan dalam satu transaksi, menghitung ulang `ratingAvg`/`ratingCount` produk, dan memberi notifikasi ke pemilik toko. Teks yang ditahan moderasi menampilkan peringatan kuning di form untuk diperbaiki dan dikirim ulang.
4. Ulasan tampil publik di detail produk dengan nama tersamar (juga dapat dibaca pengunjung tanpa login) dan dapat dilaporkan pengguna login; penulis tidak dapat mengeditnya — hanya dapat menghapus lalu menulis baru; pemilik hanya membaca (balasan di fase berikutnya).

## 9. Spesifikasi halaman UI

Storefront publik berada di `/` dan terbuka untuk seluruh pengguna tanpa login/register; pengunjung dapat melihat-lihat (termasuk rating dan ulasan produk) dan menyimpan produk di keranjang lokal. Satu halaman login bersama di `/masuk` melayani semua role (termasuk tombol Masuk dengan Google), dan setelah login pengguna diarahkan sesuai role atau ke `next` (mengikuti PRD role tersebut); akun Google tanpa HP terverifikasi diarahkan ke verifikasi nomor HP (9.17). Menyelesaikan transaksi (checkout), chat, dan menulis ulasan mensyaratkan login `CUSTOMER`. Halaman di bawah adalah target untuk pekerjaan "membuat halaman UI role pelanggan".

### 9.0 Peta rute dan akses

| Rute | Halaman | Akses |
| --- | --- | --- |
| `/` | Beranda / storefront (9.1) | Publik |
| `/masuk` | Login semua role (9.2) | Publik; yang sudah login dialihkan sesuai role |
| `/daftar` | Registrasi pelanggan (9.3) | Publik; yang sudah login dialihkan |
| `/toko/:slug` | Halaman toko (9.4) | Publik |
| `/toko/:slug/produk/:id` | Detail produk + rating/ulasan publik (9.5) | Publik (tulis ulasan butuh login + pembelian selesai) |
| `/keranjang` | Keranjang lokal (9.6) | Publik (checkout butuh login) |
| `/pelanggan/checkout/:shopSlug` | Checkout (9.7) | `CUSTOMER` |
| `/pelanggan/pesanan/:id/konfirmasi` | Konfirmasi pesanan (9.8) | `CUSTOMER` |
| `/pelanggan/pesanan` | Pesanan saya (9.9) | `CUSTOMER` |
| `/pelanggan/pesanan/:id` | Detail pesanan (9.10) | `CUSTOMER` |
| `/pelanggan/notifikasi` | Notifikasi (9.11) | `CUSTOMER` |
| `/pelanggan/profil` | Profil (9.12) | `CUSTOMER` |
| `/pelanggan/profil/no-hp` | Verifikasi nomor HP OTP (9.17) | `CUSTOMER` (terutama akun Google) |
| `/pelanggan/profil/password` | Ganti kata sandi (9.13, Could) | `CUSTOMER` |
| `/pelanggan/pesanan/:id/items/:itemId/ulasan` | Form beri ulasan produk (9.16) | `CUSTOMER` pemilik pesanan `selesai` |
| `/pelanggan/chat` | Chat pelanggan–pemilik (9.14; UI sudah ada) | `CUSTOMER` |
| `/pelanggan/pesanan/:id/pembayaran` | Status pembayaran online (9.15) | `CUSTOMER` |

**Aturan rute:**

- Halaman yang bisa dipakai tanpa login adalah storefront, toko, detail produk (termasuk membaca rating/ulasan), keranjang lokal, login, dan registrasi; halaman-halaman itu **tidak** berada di bawah `/pelanggan`. Tamu boleh mengisi keranjang lokal di perangkatnya.
- Pengunjung tanpa login yang menekan checkout, tombol chat, "Tulis ulasan", atau membuka `/pelanggan/...` dialihkan ke `/masuk?next=<rute asal>`; setelah login berhasil pengguna kembali ke `next` (keranjang lokal dipertahankan). Tanpa token, halaman publik dan `/keranjang` tetap dibuka tanpa pengalihan. Akun Google tanpa HP terverifikasi yang mencapai checkout/chat/ulasan diarahkan ke `/pelanggan/profil/no-hp?next=<rute asal>`.
- Token role selain `CUSTOMER` yang membuka rute `/pelanggan/...` dialihkan ke area rolenya. Token pelanggan yang membuka rute panel admin, pemilik, atau staf ditolak (403) atau dialihkan ke beranda.
- Pengguna yang sudah login membuka `/masuk` atau `/daftar` langsung dialihkan sesuai role.
- Penamaan rute boleh disesuaikan tim UI, selama prinsip di atas dipertahankan.

**Ketentuan umum semua halaman:**

- **Layout:** header atas berisi logo Ratis, pencarian toko (pencarian produk lintas toko = Could, P15), ikon keranjang dengan badge jumlah item lokal (dapat dibuka tamu), lonceng notifikasi dengan badge belum dibaca (hanya saat login), dan nama pelanggan dengan menu profil dan logout (atau tombol Masuk dan Daftar bila belum login). Tanpa sidebar panel toko; menu panel toko tidak ditampilkan.
- **Mobile-first / responsif:** layar 390 px wajib; tabel berubah menjadi kartu atau digeser horizontal; aksi utama mudah dijangkau satu tangan; keranjang dan checkout nyaman di ponsel.
- **State tampilan:** setiap halaman punya loading (kerangka atau spinner), kosong (pesan dan ajakan aksi), dan error (pesan jelas dan tombol Coba lagi). Saat backend gratis sedang bangun (cold start): kerangka dan teks "Menyiapkan data, mohon tunggu".
- **Umpan balik:** setiap aksi menampilkan toast sukses atau gagal; aksi berisiko (batalkan pesanan, hapus dari keranjang, ganti password) lewat dialog konfirmasi; tombol submit berstatus loading dan nonaktif.
- **Format:** nominal Rupiah tanpa desimal, tanggal dan waktu WIB, label form selalu terlihat, pesan error bahasa Indonesia, kontras cukup, warna dan tipografi konsisten dengan panel lain.
- **Aturan desain rulebook:** UI dibuat sendiri tanpa template, dan tidak memuat banner iklan atau materi promosi; teks bersifat informatif.
- **Proteksi rute:** mengikuti 9.0. Keranjang lokal dapat dibangun tamu maupun setelah login, dipertahankan saat reload dan melewati login, serta tidak dihapus saat logout.

### 9.1 Beranda / storefront (publik)

**Tujuan:** pintu masuk pelanggan untuk menemukan toko.

**Rute:** `/`

**Komponen dan fitur:**

1. Judul singkat dan kolom pencarian toko `q` (tidak peka huruf besar kecil, dengan jeda sekitar 400 ms sebelum mencari).
2. Grid kartu toko: foto (placeholder bila kosong), nama, deskripsi singkat yang dipotong, jumlah produk, dan tombol "Lihat toko".
3. Pengurutan terbaru, jumlah hasil, pagination 10 per halaman, dan tombol Reset pencarian.
4. Daftar kategori aktif dari `GET /public/categories`; filter kategori pada daftar toko memakai query `category` pada `GET /public/shops` (hanya toko aktif dengan produk aktif pada kategori itu), dan kategori juga dipakai pada halaman toko (9.4).
5. Tautan Masuk dan Daftar (bila belum login) serta akses keranjang di header; ikon keranjang dapat dibuka tamu untuk melihat keranjang lokal.
6. (Could, P15) Tab "Toko | Produk" untuk pencarian produk lintas toko; kartu produk menampilkan rating agregat bila ada.
7. **Bagian Flash Sale** (P20) setelah "Belanja per Kategori": header dengan ikon petir dan countdown menuju akhir hari, lalu grid kartu produk berdiskon (badge karcis "Diskon X%" menggantikan badge stok pada foto, harga normal tercoret di atas harga Flash Sale) dengan bentuk kartu yang sama seperti "Produk Pilihan".

**Perilaku:** kata kunci dan halaman tercermin di URL (`?q=&page=`) agar bisa dimuat ulang atau dibagikan; klik kartu membuka `/toko/:slug`; hanya toko `aktif` yang tampil. Halaman ini terbuka penuh tanpa login (pengunjung tidak diarahkan ke login hanya untuk melihat/mencari).

**State khusus:** kosong "Belum ada toko yang cocok" dengan tombol Reset; saat tidak ada toko aktif sama sekali tampil pesan kosong, bukan error.

### 9.2 Login (semua role)

**Tujuan:** pintu masuk aman untuk semua role dengan satu halaman.

**Rute:** `/masuk`

**Komponen dan fitur:**

1. Form email dan password dengan validasi langsung (format email, kolom wajib).
2. Tombol tampilkan atau sembunyikan password; tombol Masuk berstatus loading dan nonaktif saat permintaan berjalan.
3. Pesan error di atas form: "Email atau password salah", "Akun dinonaktifkan", "Terlalu banyak percobaan, coba lagi nanti" (429).
4. Tautan ke registrasi pelanggan (`/daftar`).
5. Pengalihan setelah login: pelanggan ke `next` (mis. keranjang/checkout/chat/ulasan yang tertunda) atau `/`; owner, staf, dan admin ke area masing-masing.
6. Pengguna yang sudah login membuka halaman ini langsung dialihkan; identitas visual Ratis (logo dan nama).
7. **Tombol "Masuk dengan Google"** (P19) di bawah form, dipisahkan pemisah "atau": memicu alur Google Sign-In, mengirim kredensial ke `POST /auth/google`, lalu pengalihan yang sama seperti login password. Bila akun Google-nya belum memiliki nomor HP terverifikasi, pengguna diarahkan ke halaman verifikasi HP (9.17) sebelum `next` transaksi dijalankan. Tombol tidak ditampilkan bila `GOOGLE_CLIENT_ID` belum dikonfigurasi; saat permintaan berjalan tombol berstatus loading/nonaktif.

**Perilaku:** Enter mengirim form; fokus awal pada email; pesan error hilang saat pengguna mulai mengetik ulang; pesan "Sesi berakhir, silakan masuk lagi" tampil bila datang dari token kedaluwarsa.

### 9.3 Registrasi pelanggan

**Tujuan:** membuat akun pelanggan tanpa bantuan siapa pun.

**Rute:** `/daftar`

**Komponen dan fitur:**

1. Form lima kolom dengan label selalu terlihat: nama (2 sampai 100 karakter), email, nomor HP (8 sampai 20 karakter, boleh `+62`), password (8 sampai 72 karakter), dan konfirmasi password; validasi langsung per kolom.
2. Penunjuk syarat password yang berubah saat mengetik (panjang minimal terpenuhi atau belum).
3. Tombol tampilkan atau sembunyikan untuk kedua kolom password.
4. Tombol Daftar berstatus loading dan nonaktif agar tidak terkirim ganda.
5. Pesan error per kolom dari server: 409 email sudah terdaftar tampil di bawah kolom email; 400 tampil di kolom terkait.
6. Tautan "Sudah punya akun? Masuk" dan catatan singkat bahwa akun pelanggan tidak membuat toko.
7. Setelah sukses: masuk otomatis, toast sukses, lalu dialihkan ke `next` atau `/`.
8. Alternatif tanpa form: tombol **"Masuk dengan Google"** (P19) dengan perilaku dan keadaan loading/error yang sama seperti di `/masuk`; akun Google baru langsung menjadi pelanggan lalu diarahkan melengkapi verifikasi nomor HP (OTP) sebelum transaksi.

**Perilaku:** email diubah menjadi huruf kecil saat dikirim; fokus awal pada kolom nama; Enter mengirim form; pelanggan yang sudah login dialihkan.

**State khusus:** gangguan jaringan menampilkan pesan umum dengan tombol Coba lagi, dan isi form tidak hilang.

### 9.4 Halaman toko (detail toko)

**Tujuan:** melihat profil toko dan katalog produknya.

**Rute:** `/toko/:slug`

**Komponen dan fitur:**

1. Header toko: foto, nama, deskripsi, alamat, nomor HP publik toko, dan badge `aktif`.
2. Pencarian nama produk (di sisi klien dari data toko), filter kategori berupa chip, dan pengurutan (nama atau harga).
3. Kartu produk: foto, nama, kategori, harga, stok dan satuan, **rating agregat** (bintang rata-rata satu desimal + jumlah ulasan, atau "Belum ada penilaian"), serta badge "Stok menipis" atau "Stok habis".
4. Tombol "Tambah ke keranjang" dengan toast dan badge keranjang yang langsung bertambah (termasuk untuk tamu, ke keranjang lokal); nonaktif bila stok habis atau toko tidak aktif.
5. Tautan ke detail produk pada kartu.
6. Tautan kembali ke storefront.
7. Tombol chat ke pemilik toko; sebagai tamu klik tombol dialihkan ke login dengan `next` ke chat (P17).

**Perilaku:** produk nonaktif tidak tampil; produk stok 0 tetap tampil tetapi tidak dapat ditambahkan; kontak pribadi pemilik tidak tampil.

**State khusus:** 404 ramah bila toko tidak ditemukan atau tidak `aktif`; katalog kosong; pencarian tanpa hasil dengan tombol Reset.

### 9.5 Detail produk

**Tujuan:** memutuskan membeli.

**Rute:** `/toko/:slug/produk/:id`

**Komponen dan fitur:**

1. Foto, nama, kategori, harga, stok, satuan, `minStock` bila ada, dan deskripsi.
2. Nama toko dengan tautan ke halaman toko, dan breadcrumb (Beranda, Toko, Produk).
3. Badge "Stok menipis" atau "Stok habis".
4. Pemilih jumlah (tombol plus dan minus, bilangan bulat 1 sampai min(99, stok)); tidak bisa melebihi stok.
5. Tombol "Tambah ke keranjang" dan "Pesan sekarang" (tambah ke keranjang lokal lalu ke checkout; bila belum login, checkout mengarahkan ke `/masuk?next=/pelanggan/checkout/:shopSlug` dan setelah login langsung ke checkout dengan keranjang utuh).
6. Tautan kembali ke toko.
7. Tombol chat ke pemilik (tamu dialihkan ke login, P17).
8. **Bagian rating & ulasan (publik):** ringkasan rata-rata satu desimal, jumlah ulasan, dan distribusi bintang 5–1; daftar ulasan (nama pengulas **tersamar**, mis. "Budi S.", bintang, teks, galeri media gambar/video dengan dialog perbesar/preview video, waktu WIB) terurut terbaru dengan pagination; tombol "Laporkan" pada ulasan terbit (hanya tampil untuk pengguna login); tombol "Tulis ulasan" yang untuk tamu mengarahkan ke login, untuk pelanggan yang belum memenuhi syarat menampilkan penjelasan, dan untuk pelanggan yang memenuhi syarat membuka form (9.16). Produk tanpa ulasan menampilkan "Belum ada penilaian".
9. **Bagian "Pilihan lainnya untukmu"** di bawah ulasan terakhir: grid kartu produk maksimal 4 dengan tema yang sama (prioritas produk satu kategori, lalu satu toko, lalu produk lain terlaris sebagai pengisi), satu tema visual dengan kartu beranda (termasuk tampilan Flash Sale bila produk terkait sedang diskon). Judul bagian sejajar dengan tautan "Lihat Semua" di kanannya menuju daftar produk beranda. Produk yang sedang dilihat tidak ikut ditampilkan.

**Perilaku:** data produk diambil dari `GET /public/shops/:slug` lalu dipilih berdasarkan `id`, sehingga halaman tetap bisa dimuat ulang langsung; ulasan dimuat dari `GET /public/products/:id/reviews`. Halaman ini terbuka penuh tanpa login.

**State khusus:** produk nonaktif, toko tidak aktif, atau produk tidak ditemukan menampilkan 404 ramah; stok habis menonaktifkan tombol tambah; daftar ulasan kosong menampilkan pesan "Belum ada ulasan untuk produk ini".

### 9.6 Keranjang

**Tujuan:** meninjau belanjaan sebelum checkout.

**Rute:** `/keranjang` (publik; checkout dari halaman ini wajib login)

**Komponen dan fitur:**

1. Grup per toko; setiap item menampilkan foto, nama, harga, stok, jumlah (plus dan minus), subtotal, dan tombol hapus.
2. Peringatan bila stok berubah, harga berubah, atau produk tidak lagi dijual; item bermasalah ditandai dan tidak bisa dipesan.
3. Total per toko dan tombol "Checkout" per toko.
4. Tombol hapus per item (dengan konfirmasi) dan "Kosongkan toko ini" untuk seluruh grup.
5. Badge jumlah item di header yang sinkron dengan isi keranjang.
6. Keranjang kosong menampilkan ajakan belanja dan tombol ke storefront.

**Perilaku:** saat halaman dibuka, frontend memuat ulang `GET /public/shops/:slug` untuk tiap toko di keranjang agar stok dan harga terbaru; tamu dapat membuka dan mengubah keranjang lokalnya. Tombol checkout sebagai tamu (atau sebagai akun Google tanpa HP terverifikasi) mengarahkan ke `/masuk?next=/pelanggan/checkout/:shopSlug` (atau verifikasi HP bila sudah login) dan keranjang lokal dipertahankan melewati login.

**Penyimpanan lokal (saran struktur):** kunci `ratis_cart_v1` berisi objek per `shopSlug`, tiap toko memuat `shopName` dan `items` (`productId`, `name`, `price`, `quantity`, `photoUrl`, `stock`, `stockUnit`). Keranjang bertahan saat reload, tidak tersinkron antar perangkat, dan grup toko dikosongkan setelah checkout toko itu sukses.

### 9.7 Checkout

**Tujuan:** membuat pesanan untuk satu toko.

**Rute:** `/pelanggan/checkout/:shopSlug`

**Komponen dan fitur:**

1. Ringkasan item dan total toko tersebut, dengan harga dan stok divalidasi ulang sebelum ditampilkan.
2. Pilihan tujuan `ambil` atau `antar` (radio); kolom alamat muncul dan wajib (10 sampai 300 karakter) bila `antar`. Pilihan metode pembayaran menyesuaikan: memilih `antar` menonaktifkan/menyembunyikan Tunai dan menampilkan keterangan wajib bayar di muka.
3. Catatan opsional (usulan maksimal 300 karakter) dengan penghitung karakter.
4. Metode pembayaran berupa pilihan radio dengan kunci kombinasi tujuan×pembayaran: **"Bayar langsung di toko (Tunai)"** hanya tampil/aktif bila tujuan `ambil` (disertai kotak info "Bayar tunai di kasir saat pengambilan; Ratis tidak memproses pembayaran"); **"Transfer manual di muka"** (`Transfer Bank`, untuk `ambil`/`antar`, disertai keterangan membayar ke rekening toko di luar sistem dan ditandai lunas oleh toko lewat "Tandai Dibayar", tanpa unggah bukti di Ratis); dan **"Bayar online via Midtrans"** (`Online`) dengan sub-pilihan di Snap: **QRIS** atau **Virtual Account bank**, disertai keterangan batas bayar 24 jam. Bila tujuan `antar`, pilihan Tunai tidak ditampilkan dan UI menjelaskan pembayaran di muka wajib (COD belum tersedia). Opsi online hanya tampil bila Midtrans sandbox dikonfigurasi (P16); bila tidak, pilihan manual tetap dapat dipakai.
5. Data penerima (nama dan nomor HP dari akun) tampil dan tidak bisa diubah di sini.
6. Tombol "Buat pesanan" dengan dialog konfirmasi akhir, berstatus loading dan nonaktif agar tidak terkirim ganda.
7. Error dari server (409 stok kurang, 409 toko tidak aktif, 400 validasi) tampil jelas, dan keranjang diperbarui.

**Perilaku:** pelanggan yang belum login dialihkan ke `/masuk?next=...` lalu kembali ke halaman ini dengan keranjang lokal utuh; akun Google tanpa HP terverifikasi dialihkan ke verifikasi HP (9.17) dengan `next` kembali ke checkout; isi form dipertahankan saat terjadi error; `paymentStatus` tidak dikirim dari klien. Setelah sukses, grup keranjang toko itu dikosongkan dan pengguna dialihkan ke halaman konfirmasi; bila memilih online, halaman konfirmasi menampilkan tombol membuka Snap Midtrans (QRIS/VA) beserta batas 24 jam.

### 9.8 Konfirmasi pesanan

**Tujuan:** memastikan pelanggan tahu pesanannya sudah dibuat dan apa langkah berikutnya.

**Rute:** `/pelanggan/pesanan/:id/konfirmasi`

**Komponen dan fitur:**

1. Banner sukses dengan kode pesanan `RTS-...` dan tombol Salin kode.
2. Status `pending` (badge), nama toko dengan tautan, dan waktu dibuat (WIB).
3. Daftar item (nama, jumlah, harga satuan, subtotal) dan total.
4. Tujuan, alamat, catatan, dan metode pembayaran yang dipilih.
5. Kotak instruksi pembayaran sesuai metode: tunai (`ambil`) — **bayar tunai di kasir saat pengambilan** dengan kontak toko (nomor HP dengan tautan telepon, dan alamat) bila tersedia; transfer manual — **bayar di muka ke rekening toko di luar sistem**, ditandai lunas oleh toko lewat "Tandai Dibayar" (tanpa unggah bukti); online — status `paymentStatus`, tombol **"Bayar sekarang"** yang membuka Snap Midtrans sandbox (QRIS/VA bank), keterangan bahwa status pesanan tetap `pending` sampai toko memproses, dan peringatan bahwa pesanan online yang belum dibayar dalam 24 jam otomatis dibatalkan.
6. Tombol "Lihat pesanan" (ke detail) dan "Kembali belanja".

**Perilaku:** halaman hanya bisa dibuka pemilik pesanan (data dari `GET /orders/me/:id`); tetap tampil setelah dimuat ulang; bila status pesanan sudah berubah dari `pending`, tampil banner status terkini.

**State khusus:** pesanan tidak ditemukan atau milik orang lain tampil 404 ramah; loading dan error mengikuti ketentuan umum.

### 9.9 Pesanan saya (riwayat pelanggan)

**Tujuan:** melihat semua pesanan milik pelanggan.

**Rute:** `/pelanggan/pesanan`

**Komponen dan fitur:**

1. Filter status (chip: semua, `pending`, `diproses`, `selesai`, `dibatalkan`).
2. Filter rentang tanggal dan pencarian kode pesanan.
3. Daftar (tabel di desktop, kartu di ponsel): kode, tanggal WIB, nama toko, jumlah item, total, badge status berwarna, dan tautan "Lihat detail".
4. Urutan terbaru di atas, pagination 10 per halaman, dan jumlah hasil sesuai filter.
5. Tombol Reset filter.
6. Hanya pesanan milik pelanggan yang login.

**Perilaku:** filter dan halaman tercermin di URL; klik baris membuka detail.

**State khusus:** kosong "Belum ada pesanan" dengan tombol "Mulai belanja"; filter tanpa hasil menampilkan Reset.

### 9.10 Detail pesanan pelanggan

**Tujuan:** melihat detail pesanan, status, dan riwayatnya.

**Rute:** `/pelanggan/pesanan/:id`

**Komponen dan fitur:**

1. Header: kode pesanan, badge status, tanggal dibuat, dan nama toko dengan tautan.
2. Rincian: tujuan, alamat, catatan, metode pembayaran, status pembayaran, dan total.
3. Daftar item snapshot (nama produk, jumlah, harga satuan, subtotal).
4. Timeline riwayat status (dari, ke, waktu, catatan atau alasan, pelaku), serta `completedAt` atau `cancelledAt` dan alasan bila `dibatalkan`.
5. Banner penjelasan status: `pending` ("Menunggu toko memproses"), `diproses`, `selesai`, dan `dibatalkan` beserta alasan.
6. Tombol **Batalkan** hanya saat `pending` (dialog konfirmasi dengan alasan opsional dan penghitung 300 karakter); "Pesan ulang" (Could); tombol Kembali; tidak ada tombol edit. Untuk pesanan `antar` berstatus `diproses`, banner menampilkan tombol **"Pesanan diterima"** (dialog konfirmasi; setelah itu status `selesai` dan ulasan terbuka). Untuk pesanan `selesai`, setiap item menampilkan tombol **"Beri ulasan"** (atau label "Sudah diulas" dengan tombol hapus ulasan sendiri bila sudah diulas; tanpa tombol edit ulasan); untuk pembayaran online yang belum lunas, banner pembayaran menampilkan tombol **"Bayar sekarang"** ke Snap Midtrans beserta sisa batas 24 jam.

**Perilaku:** status dimuat ulang berkala dan saat tab kembali aktif; konflik status (409) menampilkan pesan lalu memuat ulang; pesanan orang lain menampilkan 403 atau 404 tanpa data.

### 9.11 Notifikasi pelanggan

**Tujuan:** memberi informasi pesanan tanpa meninggalkan aplikasi.

**Rute:** `/pelanggan/notifikasi`

**Komponen dan fitur:**

1. Ikon lonceng di header dengan badge jumlah belum dibaca (maksimal tampil "99+").
2. Dropdown berisi 5 notifikasi terbaru dan tautan "Lihat semua".
3. Halaman daftar lengkap: judul, pesan singkat, waktu WIB, status baca, dan ikon sesuai jenis (dibuat, diproses, selesai, dibatalkan, pembayaran berhasil, auto-batal, chat masuk).
4. Filter Semua dan Belum dibaca.
5. Klik item menandainya dibaca dan membuka detail pesanan terkait.
6. Tombol "Tandai semua dibaca".

**Perilaku:** polling sekitar 30 detik dan saat tab kembali aktif; menandai dibaca langsung mengurangi badge; bila pesanan terkait sudah tidak ada, tautan mengarah ke daftar pesanan.

**State khusus:** kosong "Belum ada notifikasi"; loading dan error mengikuti ketentuan umum.

### 9.12 Profil pelanggan

**Tujuan:** mengelola data akun sendiri.

**Rute:** `/pelanggan/profil`

**Komponen dan fitur:**

1. Kartu identitas: nama, email, nomor HP, role, **metode login (Email/Google)**, status verifikasi nomor HP, status akun, dan tanggal daftar. Akun Google dengan nomor HP kosong/belum terverifikasi menampilkan kartu **"Lengkapi nomor HP"** yang menaut ke halaman verifikasi HP (9.17) dengan keterangan transaksi terkunci sampai verifikasi selesai.
2. Form ubah nama dan nomor HP dengan validasi, tombol Simpan berstatus loading, dan toast sukses. Untuk akun Google, perubahan nomor HP dilakukan lewat alur verifikasi OTP (9.17), bukan simpan langsung.
3. Email tampil hanya baca (mengikuti kebijakan tim), dengan keterangan singkat. Untuk akun Google-only, halaman juga menampilkan keterangan "Akun masuk via Google; tidak ada password lokal" pada pintasan ganti kata sandi.
4. Pintasan ke "Pesanan saya" dan "Notifikasi".
5. Tombol Logout (token dihapus, keranjang lokal tetap ada).
6. (Could) Tautan ke ganti kata sandi dan bagian alamat tersimpan (P13).

**Perilaku:** perubahan nama dan nomor HP tidak mengubah snapshot pada pesanan lama; error validasi tampil per kolom; email duplikat atau input tidak valid ditangani sesuai kode 400 atau 409.

### 9.13 Ganti kata sandi pelanggan (Could)

**Tujuan:** mengganti password sendiri dengan aman.

**Rute:** `/pelanggan/profil/password`

**Komponen dan fitur:**

1. Tiga kolom: password lama, password baru (8 sampai 72 karakter), dan konfirmasi password baru.
2. Tombol tampilkan atau sembunyikan pada tiap kolom.
3. Validasi langsung: kolom wajib, konfirmasi sama, dan password baru tidak boleh sama dengan password lama.
4. Dialog konfirmasi sebelum menyimpan; tombol berstatus loading dan nonaktif.
5. Pesan error bila password lama salah (400); setelah sukses form dikosongkan dan muncul toast.

**Perilaku:** tidak ada reset password lewat email pada versi ini; kebijakan sesi setelah ganti password mengikuti implementasi auth.

### 9.14 Chat pelanggan–pemilik (UI sudah ada, moderasi AI target 2.3, wajib login)

**Tujuan:** berkomunikasi dengan pemilik toko seputar produk/pesanan tanpa membagikan kontak pribadi.

**Rute:** `/pelanggan/chat` (opsional: `/pelanggan/chat/:shopSlug` untuk membuka percakapan toko tertentu).

**Komponen dan fitur:**

1. Daftar percakapan per toko: foto/nama toko, pesan terakhir, waktu WIB, badge belum dibaca.
2. Jendela chat teks: riwayat pesan, waktu, pengirim, indikator baca, dan input teks (1–1000 karakter) dengan penghitung.
3. Tombol kirim berstatus loading; pesan yang gagal tidak mengosongkan isian.
4. Banner peringatan moderasi (sekali per percakapan): "Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar."
5. Tidak ada tombol lampiran gambar/video/suara/dokumen. Hanya teks.
6. State kosong "Belum ada percakapan" dan tautan ke storefront untuk memulai chat dari halaman toko.
7. Polling ringan (mis. 15–30 detik) dan saat tab kembali aktif.

**Perilaku:** halaman dan tombol chat hanya untuk pelanggan yang sudah login dengan pemilik sebagai lawan bicara (staf tidak membalas pada versi ini) — tamu yang membuka `/pelanggan/chat` atau tombol chat dialihkan ke `/masuk?next=<rute chat>` dan kembali ke chat setelah login; akun Google tanpa HP terverifikasi diarahkan verifikasi HP dulu. Setiap pesan dipindai moderasi AI real-time: pesan yang lolos tersimpan dan lawan bicara menerima notifikasi chat masuk. Pesan yang terlarang (nomor HP/WA, kontak luar, kata kasar, lampiran) **gagal terkirim**: di layar pengirim bubble tetap terlihat sebagai bubble gagal dengan ikon tanda seru merah di sudut kanan bawah, tepat di bawahnya muncul kotak peringatan kuning dari sistem yang menjelaskan pemblokiran otomatis demi keamanan dan perlindungan data pribadi; pesan itu tidak tersimpan di server, tidak masuk riwayat penerima, dan tidak menambah unread lawan bicara. Klik percakapan menandai pesan lawan bicara sudah dibaca.

**State khusus:** 400 `CHAT_CONTACT_BLOCKED`/`CHAT_ABUSE_BLOCKED`/`CHAT_ATTACHMENT_NOT_ALLOWED` menampilkan bubble gagal kirim (ikon seru merah) + kotak kuning di bawahnya pada sesi pengirim, bukan toast sekali hilang; 429 menampilkan "Terlalu banyak pesan, coba lagi sebentar" dengan bubble tetap dapat dikirim ulang setelah jeda; 403/404 untuk percakapan yang bukan miliknya; `PHONE_VERIFICATION_REQUIRED` mengarahkan ke verifikasi HP.

### 9.15 Status pembayaran online Midtrans (target 2.3, sandbox individu)

**Tujuan:** memberi kepastian status pembayaran online tanpa mengubah alur status pesanan.

**Rute:** `/pelanggan/pesanan/:id/pembayaran` (bisa juga tampil sebagai panel di detail pesanan).

**Komponen dan fitur:**

1. Ringkasan tagihan: kode pesanan, toko, total, metode pembayaran, dan `paymentStatus` dengan badge warna.
2. Tombol "Bayar sekarang" yang membuka Snap Midtrans (popup/redirect) bila `paymentStatus` masih `belum`/`menunggu`/`gagal`/`expired`; di dalam Snap pelanggan memilih **QRIS** atau **Virtual Account bank**.
3. Tombol "Cek status pembayaran" untuk memuat ulang status dari server (polling bertahap).
4. Instruksi bahwa pembayaran online bersifat opsional dan pembayaran manual tetap tersedia sebelum transaksi dibuat, beserta peringatan batas waktu: pesanan online yang belum dibayar dalam 24 jam sejak dibuat otomatis dibatalkan dan stok dikembalikan (sisa waktu tampil pada banner bila memungkinkan).
5. Riwayat singkat status pembayaran (dibuat, menunggu, dibayar/gagal/expired) dengan waktu WIB.
6. Jika Midtrans belum dikonfigurasi, tombol dan opsi online tidak ditampilkan; halaman menjelaskan bahwa pembayaran dilakukan langsung ke toko.

**Perilaku:** setelah pembayaran berhasil, `paymentStatus` menjadi `dibayar` dan pelanggan menerima notifikasi; status pesanan tetap sampai toko memproses. Menutup popup tidak membatalkan pesanan; pelanggan dapat membuka kembali atau membatalkan pesanan selagi `pending`.

**State khusus:** transaksi `expired` menampilkan ajakan membuat transaksi baru; `gagal` menampilkan sebab umum dan tombol coba lagi; pesanan `dibatalkan`/`selesai` tidak menampilkan aksi bayar.

### 9.16 Form rating dan ulasan produk (baru, P18)

**Tujuan:** pelanggan yang memenuhi syarat memberi rating dan ulasan produk dari pesanan `selesai`, termasuk mengunggah media.

**Rute:** `/pelanggan/pesanan/:id/items/:itemId/ulasan` (dari tombol "Beri ulasan" di detail pesanan atau "Tulis ulasan"/"Ulasan Anda" di detail produk)

**Komponen dan fitur:**

1. Ringkasan produk (nama snapshot, toko, jumlah, harga satuan) dan bintang pilihan 1–5 (wajib; label teks pendamping, mis. 5 = "Sangat puas").
2. Area teks ulasan opsional (maksimal 1000 karakter) dengan penghitung karakter.
3. Pemilih media: hanya gambar/video — preview thumbnail gambar dan pemutar video kecil, tombol hapus per berkas, maksimal 6 berkas dengan maksimal 2 video; keterangan batas format/ukuran/durasi selalu tampil ("Gambar JPG/PNG/WebP maks 10 MB; video MP4/MOV/WebM maks 50 MB dan 60 detik, maks 2 video"). Bila Cloudinary belum dikonfigurasi, pemilih media tidak tampil/dinonaktifkan dengan catatan singkat dan formulir tetap dapat dikirim tanpa media.
4. Validasi langsung: format/ukuran/durasi/jumlah media ditolak dengan pesan per berkas sebelum unggah; berkas selain gambar/video (dokumen/arsip/executable) tidak pernah terkirim.
5. Alur unggah: saat Kirim, frontend meminta signature backend, mengunggah berkas langsung ke **Cloudinary** dengan progress per berkas, lalu mengirim metadata media (`publicId`, `resourceType`, `format`, `bytes`) bersama rating/teks; bila unggahan gagal, progress/error tampil dan isian tidak hilang.
6. Tombol Kirim berstatus loading/nonaktif (anti kirim ganda) dengan dialog konfirmasi bila ada media; setelah sukses, toast lalu kembali ke detail pesanan/produk dengan ulasan tampil.
7. **Kotak peringatan kuning moderasi:** bila teks ditahan moderasi AI (kontak pribadi/kata kasar), form tetap terbuka dengan kotak kuning di area teks yang menjelaskan ulasan ditahan demi keamanan dan kategori alasannya, agar penulis memperbaiki teks lalu mengirim ulang; ulasan itu tidak tayang dan tidak dihitung ke rating.
8. Tanpa fasilitas edit: ulasan terbit tidak memiliki tombol edit di mana pun; pada detail produk/pesanan penulis hanya memiliki tombol **"Hapus ulasan"** (dialog konfirmasi) yang menghitung ulang rating dan menghapus media di Cloudinary, setelah itu penulis boleh menulis ulasan baru. Pada ulasan terbit milik orang lain tampil tombol **"Laporkan"** untuk pengguna login.

**Perilaku:** hanya pelanggan login pemilik pesanan `selesai` (untuk `antar`, sesudah konfirmasi "Pesanan diterima") yang dapat membuka form ini (item lain 403/404, belum `selesai` 409, sudah ada ulasan aktif 409 dengan tampilan ulasan sendiri + hapus); tamu diarahkan ke login dengan `next` kembali ke form. Secret Cloudinary tidak pernah tampil di frontend—browser hanya menerima signature sekali pakai.

**State khusus:** belum memenuhi syarat menampilkan penjelasan ("Ulasan hanya untuk produk dari pesanan yang telah selesai"); unggahan melebihi batas menampilkan pesan format/ukuran/durasi yang jelas; jaringan putus saat unggah menampilkan tombol Coba lagi tanpa menghapus pilihan bintang/teks; Cloudinary belum dikonfigurasi tetap memungkinkan kirim ulasan tanpa media.

### 9.17 Verifikasi nomor HP OTP (baru, P19)

**Tujuan:** akun Google (dan pergantian nomor HP) melengkapi nomor HP terverifikasi sebelum menyelesaikan transaksi, mirip pola aplikasi ojek/kurir pada umumnya.

**Rute:** `/pelanggan/profil/no-hp` (juga dituju dari kartu profil 9.12 dan dari gerbang checkout/chat/ulasan dengan `?next=<rute asal>`)

**Komponen dan fitur:**

1. Kolom nomor HP (format Indonesia, boleh diawali `+62`) dengan validasi langsung dan tombol **"Kirim kode OTP"** berstatus loading/nonaktif; keterangan kanal pengiriman ("Kode dikirim via WhatsApp") dan masa berlaku 5 menit.
2. Setelah kode dikirim: enam kolom OTP (atau satu kolom kode) dengan fokus otomatis, tombol "Verifikasi", tombol "Kirim ulang kode" dengan jeda anti-spam, dan sisa waktu kedaluwarsa.
3. Pesan error jelas: kode salah, kode kedaluwarsa, terlalu banyak percobaan (429), nomor sudah tertaut akun lain (409), format nomor tidak valid.
4. Setelah verifikasi sukses: toast sukses, status profil berubah menjadi "Nomor HP terverifikasi", lalu diarahkan ke `next` semula (checkout/chat/ulasan) atau profil.
5. Keadaan sudah terverifikasi menampilkan nomor tersamar sebagian dan status terverifikasi, dengan opsi ganti nomor yang mengulang alur OTP atas nomor baru.

**Perilaku:** hanya pelanggan login yang memakai halaman ini; akun password lama yang sudah memiliki nomor HP dari registrasi tidak digerbang ke sini kecuali mengganti nomor. Pengguna boleh menunda verifikasi dan kembali ke halaman publik, tetapi checkout/chat/ulasan tetap mengarahkannya kembali ke sini.

**State khusus:** provider OTP belum dikonfigurasi menampilkan pesan "Verifikasi nomor HP sementara tidak tersedia" tanpa membuka kunci transaksi secara diam-diam; gangguan jaringan mempertahankan nomor yang diketik dan menawarkan Coba lagi.

## 10. Kriteria penerimaan dan skenario uji

Fitur dianggap selesai jika seluruh skenario Must di bawah lulus pada **versi yang sudah di-hosting**, bukan hanya di komputer lokal.

| ID | Fitur | Skenario | Hasil yang diharapkan |
| --- | --- | --- | --- |
| T1 | P1 | Registrasi pelanggan dengan data valid | Akun `CUSTOMER` dibuat, token diterbitkan, tidak ada toko, tidak ada verifikasi admin |
| T2 | P1 | Registrasi dengan email yang sudah terdaftar | Respons 409, akun baru tidak dibuat |
| T3 | P1 | Konfirmasi password tidak sama | 400, data tidak tersimpan |
| T4 | P1 | Password kurang dari 8 karakter / format email salah | 400 per kolom |
| T5 | P2 | Login pelanggan dengan data benar | Masuk area pelanggan, token tersimpan |
| T6 | P2 | Login password salah | "Email atau password salah", tidak masuk |
| T7 | P2 | Login akun dinonaktifkan admin | Pesan khusus, tidak masuk; token lama ditolak |
| T8 | P2 | Token pelanggan dipakai endpoint admin/owner/staff | 403 |
| T9 | P2 | Token pelanggan dihapus lalu membuka `/pelanggan/pesanan` | Dialihkan ke `/masuk?next=...`; setelah login kembali ke halaman semula |
| T10 | P2 | Halaman publik tanpa token | `/`, `/toko/:slug`, detail produk (termasuk rating/ulasan), `/keranjang` (lokal), `/masuk`, `/daftar` tetap bisa dibuka; checkout dan chat sebagai tamu dialihkan ke login |
| T11 | P3 | Membuka beranda tanpa login | Hanya toko `aktif` tampil |
| T12 | P3 | Mencari `q` + halaman 2 | Hanya hasil cocok; meta `page/limit/total` benar |
| T13 | P3 | Toko `nonaktif` dicari | Tidak tampil |
| T14 | P4 | Membuka `/toko/:slug` toko `aktif` | Profil + produk aktif tampil |
| T15 | P4 | Slug tidak ada / toko tidak `aktif` | 404 ramah |
| T16 | P4 | Produk nonaktif / stok habis | Produk nonaktif tidak tampil; stok habis tidak bisa dipesan |
| T17 | P5 | Buka detail produk | Harga, stok, kategori, deskripsi benar; jumlah maks = stok/99 |
| T18 | P6 | Tambah produk ke keranjang tanpa login | Berhasil ke keranjang lokal; `/keranjang` dapat dibuka tanpa login; keranjang grup per toko; checkout sebagai tamu dialihkan ke login dengan `next` ke checkout dan isi keranjang dipertahankan |
| T19 | P6 | Jumlah > stok / > 99 | Ditolak/dibatasi + peringatan |
| T20 | P6 | Keranjang multi-toko | Checkout per toko terpisah |
| T21 | P7 | Checkout tanpa login | Diarahkan login lalu kembali ke checkout |
| T22 | P7 | Checkout produk stok tidak cukup | 409 + nama produk; keranjang diperbarui; pesanan tidak dibuat |
| T23 | P7 | Checkout toko tidak `aktif` | 409; pesanan tidak dibuat |
| T24 | P7 | Total dimanipulasi dari klien | Server menghitung ulang; total benar |
| T25 | P7 | `fulfillment=antar` tanpa alamat | 400; `ambil` tanpa alamat ok |
| T26 | P7 | Field tambahan tidak dikenal dikirim, termasuk `paymentStatus` atau `customerId` | 400 (`forbidNonWhitelisted`); field checkout resmi harus terdeklarasi DTO |
| T27 | P7 | Checkout sukses | Pesanan `pending` kode `RTS-...`; stok berkurang sekali; riwayat `pending`; notifikasi toko; keranjang grup dikosongkan; snapshot produk/harga |
| T28 | P7 | Klik kirim dua kali | Tidak membuat pesanan ganda |
| T29 | P7 | Halaman konfirmasi pesanan | Kode, total, instruksi bayar di luar sistem tampil |
| T30 | P8 | Pesanan saya | Hanya pesanan milik pelanggan; filter/pencarian/pagination benar; status benar |
| T31 | P8 | Detail pesanan | Item snapshot, total, tujuan, pembayaran, timeline benar |
| T32 | P8 | Mengubah ID pesanan di URL ke pesanan orang lain | 403/404; data tidak tampil |
| T33 | P9 | Batalkan pesanan `pending` miliknya | `dibatalkan`; `cancelledAt`; riwayat; **stok kembali sekali**; tidak ada pemasukan; notifikasi toko |
| T34 | P9 | Batalkan pesanan `diproses`/`selesai`/`dibatalkan` | 409; status tidak berubah; stok tidak berubah |
| T35 | P9 | Batalkan pesanan orang lain | 403/404 |
| T36 | P9 | Klik batalkan dua kali | Tidak mengembalikan stok dua kali |
| T37 | P10 | Pesanan dibuat | Notifikasi pelanggan (konfirmasi) + notifikasi toko |
| T38 | P10 | Toko `diproses`/`selesai`/`dibatalkan` | Notifikasi pelanggan muncul; badge; tandai dibaca; tautan pesanan |
| T39 | P11 | Ubah nama/HP profil | Tersimpan; pesanan lama tidak berubah |
| T40 | P11 | Ubah profil orang lain / role | 403/404; role tidak bisa diubah pelanggan |
| T41 | Semua | Buka semua halaman pada layar ponsel 390 px | Aksi Must tetap dapat dilakukan; layout rapi |
| T42 | Semua | Pelanggan membuka rute panel toko/admin langsung | Ditolak/dialihkan; data tidak tampil |
| T43 | Semua | Logout lalu token lama dipakai | 401; tidak ada akses |
| T44 | P16 | Checkout memilih pembayaran online saat Midtrans sandbox belum dikonfigurasi | Opsi online tidak tampil/400; tidak ada transaksi; pembayaran manual sesuai kombinasi (tunai hanya `ambil`, transfer di muka) tetap bisa |
| T45 | P16 | Membuat transaksi online sandbox akun individu dengan pesanan valid (QRIS dan VA bank) | `snapToken`/`redirectUrl` dikembalikan; nominal = total server; `paymentStatus = menunggu`; pelanggan dapat membayar via QRIS maupun VA bank di Snap sandbox |
| T46 | P16 | Webhook Midtrans `settlement` valid dikirim dua kali | `paymentStatus = dibayar`; pengiriman kedua tidak menggandakan efek (idempoten) |
| T47 | P16 | Webhook dengan signature salah atau nominal tidak cocok | 400/401; status pembayaran tidak berubah |
| T48 | P16 | Pesanan dibatalkan sebelum/sesudah dibayar online | Sebelum bayar: transaksi di-expire/cancel. Sesudah bayar: refund manual di dashboard; status pesanan sesuai aturan batal |
| T49 | P17 | Kirim pesan teks normal di chat | Tersimpan, tampil di kedua sisi, unread count benar |
| T50 | P17 | Kirim nomor HP/WA dalam berbagai format (spasi, `+62`, `nol delapan`) | 400 `CHAT_CONTACT_BLOCKED`; pesan tidak tersimpan/diteruskan ke penerima; di layar pengirim tampil bubble gagal kirim dengan ikon seru merah dan kotak peringatan kuning di bawahnya; pesan tidak ada di riwayat setelah dimuat ulang |
| T51 | P17 | Kirim kata kasar/ancaman/pelecehan | 400 `CHAT_ABUSE_BLOCKED`; pesan tidak diteruskan; tercatat di log moderasi |
| T52 | P17 | Kirim field lampiran gambar/video/dokumen atau tombol lampiran | 400 `CHAT_ATTACHMENT_NOT_ALLOWED`; tidak ada tombol lampiran |
| T53 | P17 | Membuka/mengirim ke percakapan milik pelanggan lain | 403/404; data tidak tampil |
| T54 | P17 | Kode pesanan `RTS-...` atau angka stok dikirim di chat | Tidak salah diblokir sebagai nomor telepon |
| T55 | P17 | Kirim pesan melebihi rate limit | 429; pesan tidak tersimpan |
| T56 | P16/P17 | Token pelanggan dipakai webhook/endpoint pemilik, atau sebaliknya | 401/403 sesuai peran |
| T57 | P18/P6 | Tamu membuka detail produk | Rating agregat dan ulasan (teks + media, nama tersamar) tampil tanpa login; tambah ke keranjang berhasil lokal; tombol chat/ulasan mengarahkan ke login dengan `next` |
| T58 | P19 | Login via Google pengguna baru | Akun `CUSTOMER` dibuat dari profil Google terverifikasi (password/HP kosong, `phoneVerifiedAt` kosong), token diterbitkan, pengguna diarahkan melengkapi verifikasi HP sebelum transaksi lalu ke `next`/`/` |
| T59 | P19 | Login via Google pengguna lama | Email yang sama ditautkan tanpa duplikat; pelanggan dapat masuk via Google dan/atau password; akun pemilik/staf/admin diarahkan ke areanya; ID token tidak valid 401; akun nonaktif 403; akun Google tanpa HP terverifikasi ditolak transaksi dengan `PHONE_VERIFICATION_REQUIRED` |
| T60 | P18 | Produk dengan dan tanpa ulasan | Rata-rata satu desimal (mis. 4.9) dan jumlah ulasan identik dengan hitung ulang ulasan `published`; nama pengulas tampil tersamar; tanpa ulasan menampilkan "Belum ada penilaian" |
| T61 | P18 | Pembeli dengan pesanan `selesai` memberi rating 5 + ulasan + foto & video valid | Ulasan tersimpan sebagai `published`, media tersimpan dari Cloudinary (`publicId`/`resourceType`), rating produk terhitung ulang, pemilik menerima notifikasi |
| T62 | P18 | Ulasan oleh bukan pembeli, pesanan belum `selesai`/belum dikonfirmasi diterima, item orang lain, atau ulasan aktif kedua untuk item sama | Ditolak 403/404/409 sesuai kasus; rating produk tidak berubah |
| T63 | P18 | Penulis menghapus ulasannya dan menulis baru; penulis/pemilik/pelanggan lain mencoba mengedit ulasan terbit | Edit tidak tersedia/ditolak; hanya penulis dapat menghapus (rating terhitung ulang, media di-destroy di Cloudinary) lalu boleh menambah baru; percobaan lain 403/404 |
| T64 | P18 | Mengunggah PDF/DOC/ZIP/exe, gambar >10 MB, video >50 MB/>60 detik, video ketiga, atau lebih dari 6 media | 400 `REVIEW_MEDIA_NOT_ALLOWED` (atau validasi setara); tidak ada baris media tersimpan; rating tidak berubah |
| T65 | P18 | `publicId`/`secureUrl` media dipalsukan (cloud/folder lain) | Ditolak backend; tidak ada secret Cloudinary di respons/frontend; ulasan tidak tersimpan |
| T66 | P17 | Tamu membuka `/pelanggan/chat` atau menekan tombol chat | Dialihkan ke `/masuk?next=...`; panggilan API chat tanpa token 401; setelah login kembali ke chat; staf tidak dapat membalas sebagai lawan bicara |
| T67 | P7/P16 | Kombinasi `antar` + `Tunai` dipilih/dikirim manual ke API; kombinasi `ambil`+`Tunai` dan `antar`+`Transfer Bank`/`Online` | `antar`+`Tunai` tidak ditawarkan UI dan ditolak 400; kombinasi sah berhasil dengan instruksi bayar yang benar; COD tidak tersedia |
| T68 | P16 | Pesanan online sandbox belum dibayar melewati 24 jam (manipulasi waktu uji) | Sistem otomatis membatalkan dari `pending`, mengembalikan stok tepat satu kali, meng-expire transaksi, mencatat riwayat beraktor sistem, dan memberi notifikasi pelanggan + toko; webhook pembayaran sesudah itu tidak menghidupkan pesanan |
| T69 | P16/P7 | Pembayaran manual: pelanggan mencoba menandai/mengunggah bukti lunas; pemilik/staf menekan "Tandai Dibayar" setelah tunai diterima atau transfer terverifikasi di mutasi | Pelanggan tidak dapat mengubah `paymentStatus` (tidak ada endpoint/unggahan bukti untuk pelanggan); tombol panel toko mengubah `belum -> dibayar` satu kali secara idempoten |
| T70 | P8 | Pembeli menekan "Pesanan diterima" pada pesanan `antar` `diproses` miliknya; percobaan pada `ambil`, status lain, atau pesanan orang lain | Status menjadi `selesai` dengan `completedAt` dan riwayat berpelaku pelanggan, lalu ulasan item terbuka; percobaan tidak sah 409/403/404 dan status tidak berubah |
| T71 | P19 | Akun Google tanpa HP terverifikasi meminta OTP, memasukkan kode salah/kedaluwarsa, lalu kode benar | Kode salah/kedaluwarsa ditolak dan gerbang transaksi tetap terkunci (`PHONE_VERIFICATION_REQUIRED`); kode benar menyimpan `phone`+`phoneVerifiedAt`, membuka transaksi, dan mengarahkan ke `next`; nomor milik akun lain 409 |
| T72 | P18 | Ulasan berisi nomor WA/kata kasar dikirim; pengguna login menekan Laporkan pada ulasan terbit | Ulasan terlarang tidak tayang/tidak dihitung dan form menampilkan kotak kuning dengan kategori alasan untuk diperbaiki; laporan tercatat satu per pengguna dan admin dapat menyembunyikan ulasan |
| T73 | P17/P10 | Pesan chat normal dan pesan terlarang dari dua arah | Pesan normal tersimpan dan penerima menerima notifikasi chat masuk; pesan terlarang menjadi bubble gagal kirim berikon seru merah + kotak kuning hanya di pengirim, tidak sampai ke penerima dan tidak menambah unread |

## 11. Spesifikasi API

### 11.1 Konvensi

- Backend NestJS memakai global prefix **`/api`**; path di bawah ditulis relatif (mis. `POST /orders` = `POST /api/orders`).
- Endpoint publik storefront tidak memerlukan token; endpoint pelanggan memerlukan header `Authorization: Bearer <token>` dengan **role `CUSTOMER`**; `customerId` selalu dari token.
- Endpoint auth publik pelanggan: `POST /auth/register-customer`, `POST /auth/login`, `POST /auth/google` (target 2.2); endpoint pengguna: `GET /auth/me`, `POST /auth/me/phone/request-otp`, `POST /auth/me/phone/verify-otp` (target 2.3). `POST /auth/login` mengizinkan role `CUSTOMER`; endpoint Google hanya menerbitkan sesi setelah ID token Google terverifikasi di backend. Transaksi (buat pesanan/chat kirim/buat ulasan) oleh akun Google tanpa HP terverifikasi ditolak 403 `PHONE_VERIFICATION_REQUIRED`.
- Endpoint admin/owner/staff tidak dapat diakses token pelanggan (403).
- Format respons sukses `{ "data": ..., "meta": ... }`; daftar `meta` berisi `page`, `limit`, `total`.
- Format respons error `{ "statusCode": 400, "message": "...", "errors": [...] }`.
- Kode error: 400 data tidak valid; 401 belum login/token tidak valid/sesi berakhir; 403 role tidak diizinkan/akun nonaktif; 404 tidak ditemukan atau di luar cakupan; 409 konflik (status pesanan tidak valid, stok tidak mencukupi, email duplikat, toko tidak `aktif`, kode pesanan, aksi pada pesanan final); 429 rate limit login.
- Parameter daftar umum: `page` (default 1), `limit` (default 10, maksimal 50), `q`.
- ValidationPipe global `whitelist` + `forbidNonWhitelisted` + `transform`: field request harus terdeklarasi di DTO; field tak dikenal -> 400.
- Semua nominal bilangan bulat rupiah; semua waktu UTC di database, output WIB; `shopSlug`, `productId`, `orderId` dipakai sesuai kontrak; `customerId` tidak diterima dari klien.

### 11.2 Daftar endpoint

**Status kolom:** `Ada` = sudah tersedia di backend saat ini; `Target` = perlu ditambahkan/disesuaikan sesuai PRD.

| Status | Metode | Path | Fungsi | Request utama | Respons sukses | Error |
| --- | --- | --- | --- | --- | --- | --- |
| Ada | POST | `/auth/login` | Login semua role termasuk `CUSTOMER` | body: email, password | 200: accessToken, user | 400, 401, 403, 429 |
| Ada | GET | `/auth/me` | Data pengguna login | token | 200: user | 401, 403 |
| Ada | POST | `/auth/register-customer` | Registrasi pelanggan | body: name, email, phone, password, confirmPassword | 201: accessToken, user | 400, 409 |
| Target (2.2) | POST | `/auth/google` | Login/registrasi via Google (P19) | body: credential/idToken | 200/201: accessToken, user | 400, 401, 403 |
| Target (2.3) | POST | `/auth/me/phone/request-otp` | Minta OTP verifikasi nomor HP via WhatsApp (P19) | token + body: phone | 200: terkirim (kedaluwarsa 5 menit) | 400, 401, 403, 409, 429 |
| Target (2.3) | POST | `/auth/me/phone/verify-otp` | Verifikasi kode OTP nomor HP (P19) | token + body: phone, code | 200: user dengan phoneVerifiedAt | 400, 401, 403, 409, 429 |
| Ada | PATCH | `/auth/me` | Ubah profil pelanggan (nama/HP; kebijakan email) | token + body | 200: user | 400, 401, 403, 409 |
| Ada | PATCH | `/auth/me/password` | Ganti kata sandi pelanggan (Could) | token + body: currentPassword, newPassword, confirmPassword | 200 | 400, 401, 403 |
| Ada | GET | `/public/shops` | Daftar toko `aktif` | query: q, category, page, limit | 200: data + meta | - |
| Ada | GET | `/public/shops/:slug` | Detail toko + produk aktif | path: slug | 200: shop | 404 |
| Ada | GET | `/public/categories` | Kategori aktif global | - | 200: data | - |
| Ada | GET | `/public/shops/:slug/products/:id` | Detail produk publik (opsional) | path | 200: product | 404 |
| Ada | GET | `/public/products` | Cari produk lintas toko (Could, P15); kartu produk memuat `ratingAvg`/`ratingCount` mulai target 2.2 | query: q, category, page, limit | 200: data + meta | 400 |
| Target (2.2) | GET | `/public/products/:id/reviews` | Ringkasan rating + daftar ulasan publik (P18) | query: page, limit, sort (terbaru/tertinggi/terendah) | 200: summary{ratingAvg, ratingCount, distribution} + items[] (termasuk media) + meta | 404 |
| Ada | POST | `/orders` | Buat pesanan `pending` (role `CUSTOMER`); kunci kombinasi: `Tunai` hanya `ambil`, `antar` wajib di muka | body: shopSlug, items[]{productId, quantity}, fulfillment, address, note, paymentMethod (`Tunai`/`Transfer Bank`; `Online` target 2.2) | 201: pesanan + item + kode | 400, 401, 403, 409 |
| Ada | GET | `/orders/me` | Daftar pesanan pelanggan | query: status, from, to, q, page, limit | 200: data + meta | 401, 403 |
| Ada | GET | `/orders/me/:id` | Detail pesanan pelanggan | path: id | 200: pesanan, item, riwayat | 401, 403, 404 |
| Ada | PATCH | `/orders/me/:id/cancel` | Batalkan pesanan pelanggan selagi `pending` | body: cancelReason (opsional, <=300) | 200: pesanan `dibatalkan` | 401, 403, 404, 409 |
| Ada | POST | `/orders/me/:id/reorder` | Pesan ulang ke keranjang (Could) | path: id | 200 | 400, 404, 409 |
| Target (2.3) | POST | `/orders/me/:id/confirm-receipt` | Konfirmasi "Pesanan diterima" (khusus `antar` `diproses`) | token | 200: pesanan `selesai` | 401, 403, 404, 409 |
| Ada | GET | `/notifications` | Notifikasi pelanggan | query: unreadOnly, page, limit | 200: data + meta | 401, 403 |
| Ada | PATCH | `/notifications/:id/read` | Tandai satu dibaca | path: id | 200 | 403, 404 |
| Ada | PATCH | `/notifications/read-all` | Tandai semua dibaca | - | 200 | 401, 403 |
| Ada | GET/POST/PATCH/DELETE | `/me/addresses...` | Alamat tersimpan (Could) | - | - | 400, 401, 403, 404 |
| Target (2.2) | POST | `/me/reviews/media/sign` | Minta signature unggah Cloudinary untuk media ulasan (P18) | body: fileName, mimeType, sizeBytes, resourceType | 200: signature params (cloudName, apiKey, timestamp, signature, folder) | 400, 401, 403 |
| Target (2.2) | POST/GET/DELETE | `/orders/me/:orderId/items/:itemId/review` | Buat/lihat/hapus ulasan milik sendiri atas item pesanan `selesai` (tanpa edit, P18) | body (POST): rating, comment, media[]{publicId, secureUrl, resourceType, format, bytes, width, height, duration} | 200/201: review + media + ringkasan rating produk | 400, 401, 403, 404, 409 |
| Target (2.3) | POST | `/public/products/:id/reviews/:reviewId/report` | Laporkan ulasan terbit (P18) | token + body: reason | 200/201: laporan tercatat | 400, 401, 403, 404, 409 |
| Ada (dasar) | GET/POST | `/customer/chat/conversations`, `/customer/chat/shops/:slug/conversation`, `/customer/chat/conversations/:id/messages` | Chat pelanggan (teks, wajib login CUSTOMER) | token; body teks | 200/201: percakapan/pesan | 400, 401, 403, 404, 429 |
| Ada (dasar) | GET/POST | `/owner/chat/conversations`, `/owner/chat/conversations/:id/messages` | Chat pemilik (teks) | token; body teks | 200/201: percakapan/pesan | 400, 401, 403, 404, 429 |
| Target (2.2) | POST | `/orders/me/:id/payment` | Buat transaksi Midtrans Snap (QRIS/VA bank) | token | 201: `snapToken`, `redirectUrl`, `paymentStatus` | 400, 401, 403, 404, 409 |
| Target (2.2) | GET | `/orders/me/:id/payment` | Status pembayaran pesanan | token | 200: payment | 401, 403, 404 |
| Publik (2.2) | POST | `/payments/midtrans/notification` | Webhook notifikasi Midtrans | body notifikasi + signature | 200 | 400, 401 |

**Catatan `POST /orders`:**

- `CreateOrderDto` mendeklarasikan `shopSlug`, `items[{productId, quantity}]`, `fulfillment`, `address` (wajib 10–300 karakter saat `fulfillment = antar`), `note` (maksimal 300 karakter), dan `paymentMethod` (`Tunai`/`Transfer Bank`; nilai `Online` untuk Midtrans ditambahkan pada target 2.2). `paymentStatus` tidak ada di DTO sehingga nilai dari klien ditolak 400 oleh `forbidNonWhitelisted`.
- Service selalu mengisi `paymentStatus` `belum` untuk pembayaran manual (`menunggu` setelah transaksi Snap dibuat untuk `Online`, target 2.2); default lain: `fulfillment = 'ambil'`, `paymentMethod = 'Transfer Bank'`, `address`/`note` null. Service menolak kombinasi `fulfillment = antar` + `paymentMethod = Tunai` dengan 400 (COD belum tersedia); `paymentStatus` manual hanya berubah lewat aksi "Tandai Dibayar" di panel toko (PRD pemilik), bukan endpoint pelanggan dan tanpa unggah bukti.
- `quantity` bilangan bulat 1 sampai 99 per produk (`ArrayMinSize(1)`).
- Pembuatan pesanan dalam satu transaksi; stok diperiksa ulang; kode `RTS-YYYYMMDD-XXXX`; snapshot `customerName`, `customerPhone`, `productName`, `unitPrice`; notifikasi `order_new` ke pemilik + staf aktif toko; `customerId` dari token.

**Catatan pembayaran Midtrans (target 2.2):**

- Endpoint pembuatan transaksi dan webhook hanya aktif bila kredensial **sandbox satu akun individu tim** (`MIDTRANS_SERVER_KEY` dan kredensial terkait) tersedia; tujuan integrasi v2.3 adalah uji coba pemasangan Midtrans pada role pelanggan, bukan production/per toko. Tanpa konfigurasi, opsi online ditolak 400 dan disembunyikan di UI.
- `order_id` Midtrans harus unik per percobaan transaksi; gunakan kode pesanan atau kode pesanan + suffix (mis. `RTS-20261208-AB12-1`). Nominal `gross_amount` diambil dari `orders.total` (integer rupiah).
- Webhook memverifikasi `signature_key = SHA512(order_id + status_code + gross_amount + serverKey)`; payload mentah disimpan untuk audit; pengiriman ulang Midtrans harus aman (idempotensi berdasarkan `transaction_id` dan status).
- Status pembayaran tidak mengubah status pesanan; transisi status pesanan tetap mengikuti bagian 7.2. Penjadwal backend memeriksa berkala pesanan `Online` berstatus `pending` yang belum `dibayar` melewati 24 jam sejak dibuat, lalu membatalkannya secara idempoten dalam transaksi (stok kembali tepat satu kali, riwayat beraktor sistem, transaksi di-expire, notifikasi ke pelanggan dan toko).

**Catatan chat dan moderasi (target 2.2):**

- Endpoint chat yang ada hanya menerima `{ body: string }`; global `whitelist` + `forbidNonWhitelisted` membuat field `image`, `video`, `file`, `attachment`, dan sejenisnya otomatis 400.
- Sebelum pesan disimpan, backend menjalankan moderasi otomatis berbasis AI secara real-time atas teks ternormalisasi, dengan deteksi kontak pribadi (pola nomor HP/WA, kata kunci `wa`/`whatsapp`/`hubungi`, variasi angka/ejaan) dan daftar kata kasar sebagai jaring pengaman. Pesan yang melanggar tidak dibuat sebagai `ChatMessage` dan tidak diteruskan ke penerima.
- Balasan error pelanggaran: `400` dengan `message` dan `code` `CHAT_CONTACT_BLOCKED`, `CHAT_ABUSE_BLOCKED`, atau `CHAT_ATTACHMENT_NOT_ALLOWED`. Frontend tidak membuang teks: pesan ditampilkan lokal sebagai bubble gagal kirim dengan ikon seru merah di kanan bawah dan kotak peringatan kuning sistem tepat di bawah bubble; bubble ini tidak dimuat dari server saat percakapan dimuat ulang.
- Setiap pelanggaran dicatat ke `chat_moderation_logs`; potongan pesan di-log dalam bentuk tersamarkan. Rate limit pesan 20/menit/pengguna.
- Seluruh endpoint `/customer/chat/...` mensyaratkan Bearer token role `CUSTOMER`; tanpa token 401 (UI mengalihkan ke `/masuk?next=...`).

**Catatan login via Google (target 2.2):**

- Backend menerima ID token Google, memverifikasinya terhadap `GOOGLE_CLIENT_ID` (signature Google, `aud`, `iss`, `exp`, `email_verified`), lalu membaca `sub`, email (huruf kecil), dan nama dari payload terverifikasi. Email/nama dari body klien tidak diterima (field di luar DTO ditolak 400).
- Pengguna baru dibuat sebagai `CUSTOMER` (`passwordHash`/`phone` nullable, `googleSubject` unik); email yang sudah terdaftar sebagai pelanggan ditautkan (`googleSubject` diisi) tanpa membuat akun kedua; email milik role lain mengembalikan pengguna role tersebut untuk pengalihan di frontend.
- Respons sukses memakai format auth yang sama (`accessToken`, user) dan JWT Ratis 8 jam; kegagalan verifikasi 401, akun nonaktif 403, konfigurasi kosong 400.
- Verifikasi HP: `POST /auth/me/phone/request-otp` memvalidasi format nomor, menyimpan hash kode 6 digit dengan kedaluwarsa 5 menit dan batas percobaan/kecepatan, lalu mengirim via WhatsApp OTP (SMS fallback) dari provider yang dikonfigurasi lewat environment; `POST /auth/me/phone/verify-otp` mencocokkan kode ter-hash, menolak nomor yang sudah dipakai akun lain (409), lalu mengisi `phone` dan `phoneVerifiedAt`. Akun Google dengan `phoneVerifiedAt` kosong menerima 403 `PHONE_VERIFICATION_REQUIRED` pada endpoint transaksi sampai verifikasi sukses; payload OTP tidak pernah berisi kode di luar kanal pengiriman.

**Catatan rating, ulasan, dan media Cloudinary (target 2.2):**

- `POST /me/reviews/media/sign` menerima nama berkas, MIME type, ukuran, durasi (video), dan `resourceType`, memvalidasi allowlist gambar/video dan batas ukuran/durasi, lalu mengembalikan parameter signed upload Cloudinary (folder `ratis/reviews`). `CLOUDINARY_API_SECRET` hanya di backend; signature dibuat per permintaan unggah. Bila Cloudinary belum dikonfigurasi, endpoint sign ditolak 400 dan pembuatan ulasan tanpa media tetap diizinkan.
- Pembuatan ulasan memvalidasi di backend: token `CUSTOMER` dengan HP terverifikasi bila via Google, kepemilikan item, pesanan induk `selesai` (untuk `antar`, sesudah konfirmasi diterima), produk sesuai item, rating 1–5, teks ≤1000, tanpa ulasan aktif lain untuk item sama, maks 6 media dan maks 2 video; setiap media divalidasi `resourceType ∈ {image, video}`, format allowlist (gambar JPG/JPEG/PNG/WebP ≤10 MB; video MP4/MOV/WebM ≤50 MB dan ≤60 detik), folder/cloud sesuai konfigurasi, dan `publicId` belum terpakai ulasan lain. Berkas di luar allowlist 400 `REVIEW_MEDIA_NOT_ALLOWED`. Tidak ada endpoint edit ulasan (PATCH ditolak/tidak tersedia); penulis hanya dapat DELETE lalu POST baru.
- Teks ulasan dipindai moderasi AI sebelum disimpan sebagai terbit, dengan deteksi pola kontak/kata kasar sebagai jaring pengaman. Teks terlarang menghasilkan 400 `REVIEW_MODERATION_BLOCKED` dengan kategori alasan umum, tidak disimpan sebagai ulasan terbit, dan dicatat untuk audit; frontend menampilkan kotak kuning agar penulis memperbaiki lalu mengirim ulang.
- Penyimpanan ulasan, baris media, dan hitung ulang cache `products.ratingAvg`/`ratingCount` (hanya ulasan `published`) dilakukan dalam satu transaksi database. Penghapusan ulasan memanggil Cloudinary Destroy bertanda tangan dari backend untuk semua medianya; kegagalan destroy dicatat untuk dibersihkan susulan.
- `GET /public/products/:id/reviews` publik tanpa token, hanya ulasan `published`, terurut default terbaru, dengan `summary{ratingAvg, ratingCount, distribution{5,4,3,2,1}}`, media tiap ulasan, dan `displayName` pengulas yang sudah tersamar; ulasan `hidden`/`deleted` tidak pernah diekspos publik. Laporan masuk lewat `POST /public/products/:id/reviews/:reviewId/report` (token `CUSTOMER`, satu per pengguna per ulasan); admin menyembunyikan dari panel admin.

## 12. Model data yang dipakai pelanggan

Pelanggan memakai model yang sudah ada; tabel tambahan diperlukan untuk fitur Must target 2.2–2.3 (`payments`, ulasan/media/laporan, OTP, dan log moderasi) sesuai baris bertanda target pada tabel di bawah.

| Tabel | Kolom utama | Dipakai untuk |
| --- | --- | --- |
| `users` | id, name, email (unik), passwordHash (nullable untuk Google-only), phone (nullable), phoneVerifiedAt (nullable), googleSubject (unik, nullable), authProvider (`password`/`google`), avatarColor, role (`CUSTOMER` default), isActive, createdAt, updatedAt | Akun pelanggan, profil, login email/password dan Google, gerbang verifikasi HP |
| `shops` | id, name, slug (unik), description, address, phone, photoUrl, status (`aktif`...), ... | Storefront; hanya `aktif` tampil/dipesan |
| `categories` | id, name, slug, isActive | Filter kategori |
| `products` | id, shopId, categoryId, name, description, price, stock, stockUnit, minStock, isActive, ratingAvg (cache, mis. 4.90; default 0), ratingCount (cache; default 0), ... | Katalog, harga, stok, validasi checkout, rating agregat (target 2.2) |
| `orders` | id, code, shopId, customerId, customerName, customerPhone, fulfillment, address, note, paymentMethod, paymentStatus, total, status, cancelReason, completedAt, cancelledAt, source, createdAt, updatedAt | Pesanan pelanggan, detail, pembatalan; `source = 'storefront'`; indeks `orders(customerId)`, `orders(customerId, createdAt)`... |
| `order_items` | id, orderId, productId, productName, quantity, unitPrice, note | Snapshot item; produk yang dihapus tidak menghapus riwayat |
| `order_status_histories` | id, orderId, fromStatus, toStatus, note, changedById, createdAt | Timeline; `changedById` pelanggan saat `pending -> dibatalkan` dan `diproses -> selesai` (konfirmasi diterima), `null`/sistem saat auto-batal 24 jam |
| `stock_movements` | id, shopId, productId, orderId, type, delta, stockBefore, stockAfter, reason, actorId, createdAt | `OUT` saat pesanan dibuat; pengembalian saat dibatalkan; `actorId` = customerId saat pelanggan membatalkan |
| `notifications` | id, userId, shopId, type, title, message, data, isRead, createdAt | Notifikasi pelanggan; `userId` = customerId |
| `CustomerAddress` | id, userId, label, recipientName, phone, address, isDefault, createdAt, updatedAt | Alamat tersimpan pelanggan (Could); hanya pemiliknya |
| `product_reviews` (target 2.2–2.3) | id, productId, shopId, orderId, orderItemId (unik untuk ulasan aktif), customerId, rating (1–5), comment (nullable), status (`published`/`hidden`/`deleted`), createdAt, updatedAt | Ulasan produk terikat item pesanan selesai (tanpa edit); sumber rating agregat; nama tampil tersamar diturunkan saat dibaca |
| `review_media` (target 2.2–2.3) | id, reviewId, cloudinaryPublicId, secureUrl, resourceType (`image`/`video`), format, bytes, width, height, duration, sortOrder, createdAt | Media ulasan di Cloudinary (gambar/video saja) |
| `review_reports` (target 2.3) | id, reviewId, reporterId, reason, createdAt; unik (reviewId, reporterId) | Laporan ulasan terbit oleh pengguna login untuk ditindaklanjuti admin |
| `review_moderation_logs` (target 2.3) | id, customerId, orderItemId (nullable), type (`contact`/`abuse`), excerpt (tersamar), createdAt | Audit ulasan ditahan moderasi AI sebelum tayang |
| `phone_verification_otps` (target 2.3) | id, userId, phone, codeHash, expiresAt, attempts, consumedAt, createdAt | Tantangan OTP WhatsApp/SMS 6 digit untuk verifikasi HP |
| `payments` (target 2.2) | id, orderId (unik), provider, midtransOrderId, snapToken, transactionId, method, status, grossAmount, paidAt, expiredAt, rawPayload, createdAt, updatedAt | Transaksi Midtrans (QRIS/VA); dipakai halaman status pembayaran |
| `chat_conversations`, `chat_messages` (Ada) | Conversation: id, shopId, customerId, customerLastReadAt, ownerLastReadAt, lastMessageAt; ChatMessage: id, conversationId, senderId, body, createdAt | Chat pelanggan–pemilik; hanya teks |
| `chat_moderation_logs` (target 2.2) | id, conversationId, senderId, type, excerpt, createdAt | Audit pelanggaran kontak/kata kasar/lampiran |

**Catatan model:**

- Role `CUSTOMER` sudah ada di enum `UserRole` dan default `@default(CUSTOMER)`; akun dibuat lewat `POST /auth/register-customer` dan dapat login lewat `POST /auth/login`.
- `orders.customerId` nullable di schema, tetapi untuk pelanggan selalu diisi dari token; snapshot `customerName`/`customerPhone` melindungi riwayat.
- `fulfillment`, `paymentMethod`, `paymentStatus` saat ini `String`; konstrain nilai di DTO/aplikasi: `ambil`/`antar`, `Tunai`/`Transfer Bank`/`Online` (target), dan `belum`/`menunggu`/`dibayar`/`gagal`/`expired`/`refund`.
- Order status enum `pending`, `diproses`, `selesai`, `dibatalkan`; kolom `cancelReason`, `cancelledAt`, `completedAt`.
- Indeks yang sudah ada: `orders(customerId)`, `orders(customerId, createdAt)`, `orders(shopId, status, createdAt)`, `notifications(userId, isRead, createdAt)`, `CustomerAddress(userId, isDefault)`, `users(email)` unik, `shops(slug)` unik, `products(shopId, isActive)`, `order_status_histories(orderId, createdAt)`, `stock_movements(productId, createdAt)`. Target 2.2–2.3 menambah: `users(googleSubject)` unik nullable, `product_reviews(orderItemId)` unik untuk ulasan aktif, `product_reviews(productId, status, createdAt)`, `product_reviews(customerId, createdAt)`, `review_media(reviewId, sortOrder)`, `review_reports(reviewId, reporterId)` unik, `phone_verification_otps(userId, phone, expiresAt)`.
- P13 alamat tersimpan (Could) memakai tabel `CustomerAddress` (relasi cascade ke `users`).
- Pemasukan otomatis `FinanceTransaction` saat `selesai` adalah wewenang toko, tidak ditampilkan pelanggan.
- **Pembayaran (target 2.2):** `orders.paymentStatus` tetap `String`; nilai yang disepakati: `belum`, `menunggu`, `dibayar`, `gagal`, `expired`, `refund`. Tabel `payments` menyimpan detail transaksi Midtrans (QRIS/VA) dan payload webhook terakhir; `orderId` unik mencegah dua transaksi aktif untuk satu pesanan (transaksi lama di-expire saat membuat yang baru).
- **Chat (target 2.2):** model `Conversation` dan `ChatMessage` sudah ada (teks). Tambahan `chat_moderation_logs` bersifat audit dan tidak diakses pelanggan. `ChatMessage` tidak menyimpan pesan yang diblokir. Lampiran tidak memiliki kolom karena tidak didukung.
- **Rating/ulasan (target 2.2):** `products.ratingAvg`/`ratingCount` adalah cache yang dihitung ulang backend dari ulasan `published`; `product_reviews.orderItemId` unik menjamin satu ulasan per item pesanan. `review_media` hanya menyimpan referensi Cloudinary (`cloudinaryPublicId`, `secureUrl`, tipe gambar/video); berkas fisik tidak disimpan di database/server Ratis.
- **Google & HP (target 2.2–2.3):** `users.passwordHash` dan `phone` menjadi nullable; `googleSubject` unik nullable, `authProvider` mencatat metode pembuatan akun (`password`/`google`, akun tertaut dapat memakai keduanya), dan `phoneVerifiedAt` menandai HP terverifikasi OTP. Tantangan OTP disimpan di `phone_verification_otps` sebagai hash kode (bukan teks terang) dengan kedaluwarsa dan batas percobaan.
- **Ulasan tanpa edit (target 2.3):** tidak ada jalur pembaruan isi ulasan; `product_reviews` hanya dibuat dan dapat dihapus (status `deleted` untuk audit, dengan ulasan aktif baru dimungkinkan setelah penghapusan), dan `review_reports`/`review_moderation_logs` mencatat laporan serta penahanan moderasi AI.
- `Payment`, `ChatModerationLog`, `ProductReview`, `ReviewMedia`, `ReviewReport`, `ReviewModerationLog`, dan `PhoneVerificationOtp` (target 2.2–2.3) memerlukan migrasi Prisma baru; belum ada di schema saat ini.

## 13. Kebutuhan non-fungsional

| Aspek | Kebutuhan |
| --- | --- |
| Keamanan | Password hash bcrypt. JWT 8 jam. Rate limit login 10/menit/IP. `helmet`. CORS hanya domain frontend. Semua input DTO `whitelist` + `forbidNonWhitelisted`. Secret hanya env. Tidak ada secret di repo. ID token Google diverifikasi di backend; `CLOUDINARY_API_SECRET` dan kunci Midtrans hanya di backend. |
| Isolasi data | `customerId` dari token; pelanggan hanya baca/ubah data sendiri; pesanan orang lain 403/404; tidak ada bocor kontak pelanggan lain; admin hanya nama. |
| Otorisasi | Role `CUSTOMER` + `isActive` diperiksa backend setiap permintaan, bukan hanya menyembunyikan menu; endpoint publik terpisah. |
| Konsistensi data | Pembuatan pesanan, pengecekan stok, pengurangan stok, pembatalan + pengembalian stok, riwayat status dalam transaksi database; anti double-submit; tidak ada pesanan setengah jadi; kode pesanan unik. |
| Performa | Halaman < 3 detik saat backend aktif; pagination; query terindeks; polling notifikasi ringan; kerangka loading; ping `GET /health`. Rating produk memakai cache terindeks (bukan agregasi besar per permintaan); media ulasan dimuat lazy dari CDN Cloudinary. |
| Ketersediaan | Backend gratis bisa tertidur; `GET /health`; state loading jelas; catatan README. |
| Kegunaan | Bahasa Indonesia; pesan error jelas; konfirmasi aksi berisiko; format Rupiah + WIB; label form; klik minimal; mobile 390 px. |
| Tampilan | Konsisten dengan panel lain; responsif mobile/tablet/desktop; kontras cukup; placeholder foto; aksesibilitas dasar (label, fokus, keyboard). |
| Kompatibilitas | Chrome, Edge, Firefox, Safari terbaru + browser ponsel Android/iOS. |
| Privasi | Data minimum; kontak pelanggan hanya untuk pesanan; tidak ada ekspor data pribadi pelanggan ke publik; notifikasi tidak membocorkan data orang lain. Ulasan publik hanya menampilkan nama pengulas yang **tersamar**, rating, teks, dan media yang memang dikirim penulis untuk ditampilkan; ulasan `hidden` tidak diekspos publik. |
| Pemeliharaan | Struktur modul NestJS (auth, storefront, orders, notifications); Swagger; seeding idempoten; frontend halaman pelanggan modular. |
| Keamanan pembayaran (target 2.3) | `serverKey` Midtrans sandbox hanya di backend; webhook diverifikasi signature; nominal dari server; idempotensi webhook dan auto-batal 24 jam; tidak ada kredensial di repo/frontend; pembayaran manual tanpa unggah bukti dan hanya ditandai toko. |
| Moderasi AI chat & ulasan (target 2.3) | Pemindaian AI real-time ditambah deteksi pola kontak/kata kasar; chat terlarang gagal terkirim (bubble gagal + kotak kuning, tidak sampai penerima), ulasan terlarang ditahan sebelum tayang (peringatan kuning); log audit; rate limit; berlaku dua arah untuk chat; chat hanya untuk pelanggan login. |
| Autentikasi Google & OTP HP (target 2.3) | Backend memverifikasi ID token (signature/audience/issuer/`email_verified`); tidak ada akun duplikat untuk email/`sub` yang sama; JWT sama dengan login biasa. OTP HP 6 digit ter-hash, kedaluwarsa 5 menit, batas percobaan/kirim; transaksi akun Google tanpa HP terverifikasi ditolak. |
| Media ulasan Cloudinary (target 2.3) | Signed upload dari backend; hanya gambar/video dalam allowlist format/ukuran/durasi/jumlah (gambar ≤10 MB; video ≤50 MB/60 detik, maks 2); `publicId` divalidasi backend; destroy aset saat ulasan dihapus; secret tidak pernah di frontend; ulasan teks tetap jalan bila Cloudinary belum dikonfigurasi. |

## 14. Data seeding untuk demo

Juri harus bisa mencoba semua alur pelanggan tanpa menyiapkan data sendiri. Seeding mencakup:

| Data | Jumlah | Keterangan |
| --- | --- | --- |
| Akun pelanggan | 2 | Role `CUSTOMER`, aktif; satu dengan pesanan, satu kosong; kredensial demo di README |
| Akun pelanggan nonaktif | 1 | Uji login ditolak |
| Toko `aktif` | >= 3 | Dengan produk, foto, kategori; untuk menelusuri + checkout |
| Toko `nonaktif`/`pending` | 1 | Tidak tampil di storefront |
| Kategori | 6 | Mengikuti seeding admin |
| Produk | Sekitar 20 | Harga/stok valid; termasuk stok menipis + stok habis; produk nonaktif; sebagian produk memiliki beberapa ulasan sehingga `ratingAvg`/`ratingCount`-nya bukan nol |
| Pesanan milik pelanggan demo | 4 | Satu tiap status `pending`, `diproses`, `selesai`, `dibatalkan`; item snapshot; riwayat; satu `pending` untuk uji pembatalan |
| Notifikasi pelanggan | 4 | Campuran belum/sudah dibaca |
| Ulasan produk (target 2.2) | 3–5 | Dari pelanggan demo atas item pesanan `selesai` (rating campuran 4–5 dan satu lebih rendah), sebagian dengan media gambar/video contoh Cloudinary; satu ulasan `hidden` untuk contoh moderasi |
| Riwayat stok | - | `OUT` pesanan + pengembalian pembatalan + pesanan `selesai` |
| Percakapan chat demo (target 2.2) | 1–2 | Satu percakapan pelanggan demo dengan toko `aktif`, berisi pesan dua arah; satu contoh pesan yang diblokir tidak masuk riwayat |
| Log moderasi chat demo (target 2.2) | 1–2 | Contoh pelanggaran `contact`/`abuse` untuk audit |
| Transaksi Midtrans sandbox (target 2.2) | 1 | Hanya jika kredensial sandbox tersedia; tidak wajib untuk demo manual pembayaran manual |
| Akun uji Google (target 2.2–2.3) | Catatan manual | Demo Google memakai akun Google penguji sungguhan (tidak dapat di-seed); README mencatat langkah uji T58/T59 dan T71 termasuk nomor uji untuk OTP provider sandbox. Akun demo lokal email/password tetap tersedia |

Kredensial akun demo dicantumkan di README; seeding idempoten dan dijalankan otomatis saat deploy awal; data toko hanya `aktif` yang bisa dipesan. Media ulasan pada seeding memakai aset contoh Cloudinary yang sudah ada (publicId/`secureUrl` contoh); unggahan ulasan baru oleh pengguna memakai kredensial Cloudinary deployment.

## 15. Rencana pengerjaan, risiko, dan keputusan tim

### 15.1 Urutan pengerjaan yang disarankan

**Backend dulu (menutup kesenjangan bagian 1.3):**

Status per Desember 2026: **B1–B7 selesai**; B8 (Midtrans), B9 (moderasi chat), B10 (login via Google), dan B11 (rating/ulasan/media Cloudinary) adalah target revisi 2.2–2.3 yang belum dikerjakan dan menunggu kredensial Midtrans, Google, Cloudinary, provider OTP, dan layanan AI.

| Tahap | Pekerjaan | Bergantung pada |
| --- | --- | --- |
| B1 | Izinkan role `CUSTOMER` login + `POST /auth/register-customer` | Modul auth, RBAC, schema |
| B2 | Lengkapi `CreateOrderDto` (fulfillment, address, note, paymentMethod; `paymentStatus` diisi server, bukan dari klien) sesuai `whitelist` | `POST /orders` |
| B3 | `GET /orders/me`, `GET /orders/me/:id` | Order model |
| B4 | `PATCH /orders/me/:id/cancel` (`pending -> dibatalkan`, stok sekali, tidak ada pemasukan, notifikasi) | Transaksi + stok + notifikasi |
| B5 | Notifikasi pelanggan + endpoint `/notifications...` | Modul notifikasi |
| B6 | Profil pelanggan `PATCH /auth/me`, ganti password (Could) | Auth |
| B7 | `GET /public/products` pencarian produk lintas toko (Could) | Modul storefront |
| B8 | Pembayaran online Midtrans sandbox individu: tabel `payments`, transaksi Snap (QRIS/VA), webhook + signature, kunci kombinasi bayar, auto-batal online 24 jam, konfirmasi diterima pembeli (`antar`), dan dukungan tombol Tandai Dibayar manual di panel toko (target 2.3) | B2, kredensial Midtrans sandbox tim |
| B9 | Moderasi chat AI + wajib login: pemindaian AI real-time dengan fallback pola kontak/kata kasar, bubble gagal kirim + kotak kuning di frontend, larangan lampiran, log moderasi, rate limit, notifikasi chat masuk (target 2.3) | Modul chat, B1, env layanan AI |
| B10 | Login via Google + verifikasi HP OTP: kolom `googleSubject`/`authProvider`/`phoneVerifiedAt`, tabel OTP, verifikasi ID token, buat/tautkan akun, kirim/verifikasi OTP WhatsApp (target 2.3) | B1, `GOOGLE_CLIENT_ID`, provider OTP |
| B11 | Rating/ulasan/media: tabel `product_reviews`/`review_media`/`review_reports`/`review_moderation_logs`, cache rating, endpoint publik dan tambah/hapus milik pelanggan (tanpa edit), moderasi AI sebelum tayang, nama tersamar, signed upload + destroy Cloudinary, fallback teks-saja (target 2.3) | B8 konfirmasi diterima, kredensial Cloudinary & AI |

**Frontend (membuat halaman UI role pelanggan — tahap berikutnya):**

| Tahap | Pekerjaan | Bergantung pada |
| --- | --- | --- |
| F1 | Area `/pelanggan`, routing, proteksi rute role `CUSTOMER` (checkout, chat, form ulasan, verifikasi HP), shared login redirect dengan `next` | B1, B10 |
| F2 | Beranda/storefront, halaman toko, detail produk (publik; tamu boleh keranjang lokal, checkout/chat/ulasan mengarahkan ke login) | `/public/*` |
| F3 | Keranjang lokal per toko (tamu dan pelanggan login) | F2 |
| F4 | Checkout + konfirmasi pesanan | B2, B3 |
| F5 | Pesanan saya + detail + pembatalan | B3, B4 |
| F6 | Notifikasi | B5 |
| F7 | Profil, ganti password, alamat tersimpan (Could) | B6 |
| F7b | Pencarian produk lintas toko (Could) | B7 |
| F10 | Opsi/status pembayaran online Midtrans sandbox QRIS/VA, kunci kombinasi, peringatan 24 jam, dan tombol Pesanan diterima (target 2.3) | B8 |
| F11 | Chat dengan banner moderasi, tanpa lampiran, gerbang login, bubble gagal kirim + kotak kuning, notifikasi chat (target 2.3) | B9 |
| F12 | Tombol Masuk dengan Google + halaman verifikasi HP OTP (target 2.3) | B10 |
| F13 | Rating/ulasan publik tersamar, laporkan, form ulasan tanpa edit dengan peringatan kuning moderasi dan unggah media Cloudinary/fallback teks (target 2.3) | B11, F2/F5 |
| F8 | State, responsif 390 px, aksesibilitas, konsistensi visual | Semua |
| F9 | Uji skenario T1-T73 pada versi hosting | Semua |

### 15.2 Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Regresi login/registrasi pelanggan | Fitur pelanggan tidak bisa diuji | Jaga `POST /auth/login` mengizinkan `CUSTOMER`; uji `POST /auth/register-customer` |
| Field checkout tidak sinkron dengan DTO | Checkout tujuan/alamat gagal | Jaga `CreateOrderDto` dan service tetap sinkron; uji T25 dan T26 |
| Stok tidak sinkron konkuren | Stok negatif / overselling | Transaksi DB, cek stok saat create + cancel, uji konkuren |
| Pembatalan ganda mengembalikan stok dua kali | Stok salah | Cek status dalam transaksi; 409; idempotensi |
| Total dimanipulasi klien | Kerugian toko/pelanggan | Hitung server; snapshot harga |
| Data pelanggan bocor | Privasi | `customerId` dari token; scope query; 403/404; data minimum |
| Keranjang hilang | Pengalaman buruk | `localStorage`; validasi ulang saat checkout |
| Backend tertidur | Halaman lambat | `/health`, ping, loading state, README |
| Scope terlalu besar | Fitur Must tidak selesai | Kerjakan Must dulu; tunda Could (P12-P15, notifikasi reminder) |
| Alur pembayaran disalahpahami | Ekspektasi salah | UI + PRD tegas membedakan manual (di luar sistem, tanpa unggah bukti, ditandai toko) dan online (Midtrans sandbox, QRIS/VA, batas 24 jam); `paymentStatus` tidak mengubah status pesanan |
| Tampilan hanya desktop | Pelanggan ponsel tidak nyaman | Mobile-first; uji 390 px |
| Pelanggan menandai pesanan sendiri sebagai lunas | Data pembayaran tidak tepercaya | `paymentStatus` tidak ada di DTO pelanggan; server mengisi `belum` (manual) / `menunggu` (online); hanya toko (manual) atau webhook Midtrans terverifikasi (online) yang mengubahnya |
| UI memakai template atau bernuansa promosi | Melanggar rulebook (larangan template dan promosi), nilai berkurang | UI dibuat sendiri; tanpa banner iklan; teks bersifat informatif |
| Rute publik tercampur dengan area login | Keranjang atau login tidak bisa dibuka tanpa token | Ikuti peta rute 9.0; uji T9, T10, T18 |
| Pencarian produk lintas toko tidak tersedia | Pelanggan harus membuka toko satu per satu | Metrik dibatasi pada pencarian di dalam toko; P15 sebagai Could |
| Midtrans sandbox belum disetup/kredensial salah | Opsi pembayaran online gagal dipakai | Sembunyikan opsi online bila env kosong; manual tetap tersedia sesuai kunci kombinasi; aktifkan setelah sandbox individu siap |
| Webhook tidak terkirim/duplikat | Status pembayaran tidak sinkron | Verifikasi signature, idempotensi, endpoint cek status, rekonsiliasi manual di dashboard |
| Moderasi salah blokir (false positive) | Pesan wajar ikut diblokir | Normalisasi teks + pengecualian kode pesanan; pesan error jelas; log untuk evaluasi |
| Pengguna mengakali filter kontak | Kontak pribadi tetap lolos | Normalisasi berlapis (leetspeak, spasi, angka tersamar), kata kunci, dan review log |
| Lampiran/gambar disalahgunakan | Konten tidak pantas tersebar | Tolak field lampiran di DTO dan sembunyikan tombol lampiran di UI |
| ID token Google tidak valid / email belum terverifikasi | Login gagal atau akun salah tertaut | Verifikasi signature/audience/exp/`email_verified` di backend; tautkan berdasarkan email terverifikasi; 401/403 yang jelas; uji T58/T59 |
| Akun Google tanpa nomor HP | Snapshot penerima checkout kosong / transaksi tanpa kontak | Nomor HP nullable hanya untuk Google; gerbang verifikasi OTP sebelum transaksi (checkout/chat/ulasan); `customerPhone` snapshot tetap nullable sesuai skema untuk pesanan lama |
| Unggahan media ulasan gagal / aset yatim di Cloudinary | Ulasan gagal tersimpan atau biaya penyimpanan naik | Signed upload dengan progress + form tidak hilang; destroy aset yatim bila create gagal; destroy media saat ulasan dihapus; catat kegagalan destroy |
| Media ulasan terlarang menyamar sebagai gambar/video | Konten tidak pantas masuk ulasan publik | Allowlist format + validasi ulang `resourceType`/ukuran di backend; admin dapat menyembunyikan ulasan (`hidden`) |
| Ulasan palsu dari pengguna yang tidak membeli | Rating produk tercemar | Syarat item pada pesanan `selesai` milik sendiri + unik per item; uji T62 |
| Tamu bingung saat tombol transaksi mengarahkan ke login | Pengalaman terasa terputus | Pesan/toast jelas "Masuk untuk melanjutkan"; `next` mengembalikan ke halaman asal; halaman publik dan keranjang lokal tetap dapat dipakai tanpa login |
| Penjadwal auto-batal 24 jam terlewat/salah waktu | Stok tertahan atau pesanan lunas ikut terbatal | Periksa berkala idempoten dalam transaksi; hanya pesanan `Online` `pending` belum `dibayar`; uji manipulasi waktu T68 |
| Pembeli mengonfirmasi diterima sebelum barang benar-benar sampai | Ulasan bisa ditulis prematur / komplain sulit | Konfirmasi hanya dari pemilik pesanan `antar` `diproses`; riwayat berpelaku tercatat; toko tetap dapat menindaklanjuti lewat chat/di luar sistem |
| Moderasi AI salah blokir ulasan/chat yang sah (false positive) | Pengguna gagal berkirim/berulasan | Pesan kesalahan berkategori jelas + bubble/form tetap dapat diperbaiki dan dikirim ulang; log untuk evaluasi pola; fallback deteksi pola |
| Penyalahgunaan OTP (spam kode/biaya provider) | Biaya provider naik, pengguna terganggu | Kode ter-hash kedaluwarsa 5 menit, batas percobaan per kode dan laju kirim per nomor/IP, kirim ulang berjeda; uji T71 |
| Akun Midtrans sandbox individu tidak siap production | Pembayaran online hanya untuk uji integrasi | Manual tetap tersedia penuh; production/per toko dan settlement ditunda eksplisit di luar lingkup, bukan disamarkan selesai |

### 15.3 Keputusan tim

1. **Pembayaran manual di luar sistem, online via Midtrans sandbox.** Pembayaran manual (tunai khusus `ambil`/transfer di muka) dilakukan pelanggan-ke-toko di luar sistem tanpa unggah bukti dan ditandai toko; pembayaran online memakai Midtrans sandbox satu akun individu tim. Tidak ada escrow, penarikan dana, verifikasi manual oleh platform, atau pengembalian dana otomatis. `paymentMethod` + `paymentStatus` adalah catatan Ratis (online berubah dari webhook).
2. **Satu pesanan satu toko.** Keranjang multi-toko dipisah menjadi pesanan `pending` terpisah per toko; kode `RTS-YYYYMMDD-XXXX`.
3. **Pembatalan pelanggan hanya selagi `pending`.** Setelah `diproses`, pelanggan tidak bisa membatalkan; `selesai`/`dibatalkan` final. Alasan tidak wajib untuk pelanggan (wajib pemilik/staf).
4. **Stok dikurangi saat pesanan dibuat, dikembalikan sekali saat dibatalkan.** Tidak boleh negatif; transaksi DB; snapshot produk/harga.
5. **Total dihitung server.** Nominal integer rupiah; harga saat pesanan dibuat; WIB.
6. **Notifikasi hanya di dalam aplikasi.** Pelanggan diberi tahu perubahan pesanannya; tidak ada email/WhatsApp.
7. **Registrasi pelanggan publik, tanpa verifikasi admin.** Role `CUSTOMER`; email unik; bcrypt; tidak membuat toko.
8. **Isolasi data pelanggan.** `customerId` dari token; hanya data sendiri; kontak tidak tampil ke publik.
9. **Halaman publik vs area pelanggan.** Storefront, toko, produk, rating, ulasan, dan keranjang lokal bisa dipakai tanpa login; login wajib untuk checkout, pesanan, notifikasi, profil, chat, dan menulis ulasan. Shared login mengarahkan sesuai role.
10. **Tidak ada promo/voucher, wishlist, kurir, COD, atau aplikasi native** pada versi ini. Rating/ulasan produk (P18), chat dengan moderasi AI (P17), dan pembayaran online via Midtrans sandbox (P16) termasuk target revisi 2.2–2.3.
11. **Keranjang disimpan lokal** di perangkat pengguna (termasuk tamu); tidak ada keranjang server; validasi ulang saat checkout; login wajib saat checkout dan keranjang dipertahankan melewati login.
12. **Konsistensi dengan PRD lain.** Aturan status pesanan, stok, keuangan, token 8 jam, rate limit, format respons, dan bahasa Indonesia sama dengan PRD Admin, Pemilik UMKM, dan Staf/Kasir.
13. **Rute dan login.** Storefront publik di `/`, satu halaman login bersama di `/masuk`, dan halaman yang bisa dipakai tanpa login tidak berada di bawah `/pelanggan` (peta rute di bagian 9.0).
14. **Pencarian produk.** Pencarian produk di dalam halaman toko selalu tersedia; pencarian lintas toko adalah fitur Could (P15) dan endpoint `GET /public/products` sudah tersedia (B7), kolom rating adalah target 2.3.
15. **Status pembayaran.** `paymentStatus` tidak dikirim oleh pelanggan; server mengisinya `belum` (manual) atau `menunggu` (online); hanya toko (manual, via "Tandai Dibayar") atau webhook Midtrans terverifikasi (online) yang mengubahnya.
16. **Pembayaran online via Midtrans sandbox (target 2.3).** Satu akun Midtrans sandbox bisnis individu milik tim dipakai untuk menguji pemasangan Midtrans pada role pelanggan (bukan per toko/production). Pelanggan memilih antara bayar langsung (`Tunai` hanya `ambil`; `Transfer Bank` manual di muka) dan bayar online via Midtrans Snap (QRIS/VA bank). Opsi online hanya tampil bila kredensial sandbox dikonfigurasi; status pembayaran terpisah dari status pesanan.
17. **Pembayaran tidak mengubah status pesanan.** Kesuksesan pembayaran hanya mengubah `paymentStatus` menjadi `dibayar` dan mengirim notifikasi; pemrosesan tetap mengikuti alur pemilik/staf, kecuali konfirmasi diterima pembeli untuk `antar`. Pesanan online belum dibayar 24 jam otomatis dibatalkan sistem dengan stok kembali.
18. **Chat hanya teks dengan moderasi AI dan wajib login.** Kontak pribadi (HP/WA), kata kasar/pelecehan, serta gambar/video/dokumen diblokir; pesan yang diblokir tidak disimpan/diteruskan dan dicatat untuk audit, tetapi tampil lokal sebagai bubble gagal kirim berikon seru merah + kotak kuning. Tamu tidak dapat membuka/mengirim chat; lawan bicara adalah pemilik (staf tidak membalas pada versi ini).
19. **Tamu melihat dan menyimpan keranjang lokal.** Website terbuka tanpa login/register untuk halaman publik dan keranjang lokal; login/register (email/password atau Google) wajib sebelum checkout, chat, dan menulis ulasan.
20. **Login via Google lalu verifikasi HP.** Identitas diverifikasi backend dari ID token Google; pengguna baru menjadi pelanggan, email lama ditautkan tanpa duplikat, nomor HP/password lokal boleh kosong untuk akun Google-only, lalu nomor HP wajib dilengkapi dan diverifikasi via OTP WhatsApp (SMS fallback) sebelum menyelesaikan transaksi.
21. **Rating dan ulasan produk tanpa edit.** Rating agregat satu desimal dihitung dari ulasan `published` dengan nama pengulas tersamar; ulasan hanya dari pelanggan pemilik item pesanan `selesai` (untuk `antar` sesudah konfirmasi diterima), satu ulasan aktif per item; penulis tidak dapat mengedit — hanya menghapus lalu menulis baru; pemilik hanya membaca (balasan di fase berikutnya), admin dapat menyembunyikan yang melanggar, dan pengguna login dapat melaporkan ulasan.
22. **Media ulasan hanya gambar/video di Cloudinary.** Unggahan signed-upload (secret hanya di backend), allowlist format gambar (≤10 MB) dan video (≤50 MB/60 detik, maks 2 video, maks 6 berkas); file lain selalu ditolak; bila Cloudinary belum dikonfigurasi, ulasan teks tetap dikirim tanpa media.
23. **Kunci kombinasi fulfillment × pembayaran.** Tunai hanya untuk ambil di toko; antar wajib bayar di muka (transfer manual atau online). COD antar ditunda hingga SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan.
24. **Manual tanpa bukti unggahan.** Tidak ada fitur unggah bukti transfer; toko menandai lunas manual lewat "Tandai Dibayar" di panel toko setelah tunai diterima di kasir atau transfer terverifikasi di mutasi rekening toko.
25. **Pembeli mengonfirmasi penerimaan antar.** Tombol "Pesanan diterima" oleh pembeli pemilik mengubah `diproses -> selesai` khusus `antar` dan membuka akses ulasan; untuk `ambil`, toko yang menandai selesai saat serah-terima.

## Catatan revisi (versi 2)

- Ejaan "menelusari" diperbaiki menjadi "menelusuri" di seluruh dokumen.
- Bagian 1.3 ditandai sebagai catatan sementara dan perlu diperbarui setelah backend B1 sampai B6 selesai.
- Bagian 9 ditulis ulang: ditambah peta rute dan aturan akses (9.0), rute publik dipisah dari area `/pelanggan`, satu halaman login bersama `/masuk`, dan setiap halaman memiliki minimal 5 fitur beserta perilaku dan state.
- `paymentStatus` dikeluarkan dari DTO pelanggan; server mengisinya `belum` (bagian 1.3, P7, 11.2, 15, T26).
- Pencarian produk lintas toko ditambahkan sebagai fitur Could (P15, endpoint `GET /public/products`, tahap B7 dan F7b); metrik "Menemukan produk" disesuaikan.
- Nomor skenario uji dirapikan menjadi berurutan T1 sampai T43; T9, T10, T18, dan T26 diperbarui.
- Ditambahkan catatan sinkronisasi token 8 jam dan rate limit 10 per menit dengan PRD Admin.
- Ditambahkan risiko rulebook (template dan promosi), rute, dan pencarian produk; keputusan tim 13 sampai 15.
- Kalimat hak akses "Membuat pesanan" dan lingkup "pesanan manual" diperjelas.

## Catatan revisi (versi 3, rencana)

- Menambahkan **P16 Pembayaran online via Midtrans** (rencana v3): metode pembayaran online opsional, tabel `payments`, pembuatan transaksi Snap, webhook dengan verifikasi signature, idempotensi, dan pemisahan `paymentStatus` dari status pesanan. Pembayaran manual tetap default dan opsi online disembunyikan sampai Midtrans dikonfigurasi.
- Menambahkan **P17 Chat pelanggan–pemilik dengan moderasi privasi** (rencana v3): chat hanya teks, blokir nomor HP/WhatsApp/kontak pribadi, blokir kata kasar/pelecehan, larangan lampiran gambar/video/dokumen, pesan sistem, log moderasi, dan rate limit. Endpoint chat dasar dan UI `/pelanggan/chat` yang sudah ada tetap dipakai.
- Memperbarui bagian 2 (metrik), 4.1/4.2 (lingkup), 5 (fitur P16–P17), 6 (spesifikasi P16–P17), 7 (aturan bisnis 21–27 dan 7.3 transisi status pembayaran), 9.0 (rute chat dan status pembayaran), 9.14–9.15 (UI), 10 (T44–T56), 11.2 (endpoint chat/Midtrans), 12 (model `payments` dan `chat_moderation_logs`), 13 (keamanan/moderasi), 14 (seed chat/payment), dan 15 (tahap B8–B9, F10–F11, risiko, keputusan 16–18).
- Kedua fitur semula ditandai **rencana v3** karena Midtrans belum disetup dan moderasi chat belum diimplementasikan. **Diperbarui oleh revisi 2.2 di bawah:** keduanya kini berstatus target revisi 2.2 (bukan lagi label "rencana v3" di isi dokumen), PRD v2 tetap menjadi acuan fitur Must yang sedang dikerjakan.

## Catatan revisi (versi 2.1)

- Menyinkronkan bagian 1.3 dengan kode: backend B1–B7 sudah selesai; B8–B9 masih rencana v3.
- Memperbarui kolom Status bagian 11.2 dan catatan `POST /orders`; menambahkan query `category` pada `GET /public/shops`.
- Menambahkan model `CustomerAddress` beserta endpoint `/me/addresses` (P13) dan endpoint `POST /orders/me/:id/reorder` (P14).
- `GET /auth/me` kini mengembalikan `createdAt`; seed demo menambahkan notifikasi untuk akun pelanggan.
- Status UI alamat tersimpan dan tombol pesan ulang dicatat belum dibuat, meski backend-nya sudah tersedia.

## Catatan revisi (versi 2.2)

- **Akses publik dipertegas:** website terbuka untuk seluruh pengguna tanpa login/register hanya untuk melihat storefront, toko, produk, rating, dan ulasan (seperti marketplace pada umumnya). Bertransaksi (tambah ke keranjang, checkout), membuka chat, dan menulis ulasan wajib login/register terlebih dahulu dengan pengalihan `next`; keranjang tidak lagi dapat dipakai/dibuka tamu (P6, 9.0, 9.6, T18 diperbarui).
- **Pembayaran:** P16 dipromosikan dari rencana v3 menjadi target revisi 2.2. Metode pembayaran kini eksplisit: bayar langsung di toko (`Tunai`/`Transfer Bank` manual) atau online via **Midtrans** (`Online`: QRIS dan VA bank melalui Snap). Label "rencana v3" pada P16/P17 di isi dokumen diganti "target 2.2" (catatan historis versi 3 di atas tetap menandai asal-usulnya).
- **Chat:** akses chat pelanggan–pemilik (P17) ditegaskan wajib login — tombol chat sebagai tamu dan rute `/pelanggan/chat` mengalihkan ke `/masuk?next=...`, endpoint chat tanpa token 401.
- **Login via Google (P19/B10/F12, baru):** tombol "Masuk dengan Google" pada `/masuk` dan `/daftar`; backend memverifikasi ID token Google, membuat akun `CUSTOMER` baru atau menautkan akun pelanggan lama tanpa duplikat; `passwordHash`/`phone` nullable dan `googleSubject`/`authProvider` ditambahkan ke model (bagian 12).
- **Rating & ulasan produk (P18/B11/F13, baru):** `ratingAvg` (satu desimal) dan `ratingCount` produk, daftar ulasan publik (termasuk tamu), syarat ulasan dari pelanggan pemilik item pesanan `selesai` (satu per item), edit/hapus oleh penulis, pemilik hanya membaca, admin menyembunyikan yang melanggar; tabel `product_reviews`/`review_media` dan endpoint publik + milik pelanggan + signature Cloudinary.
- **Media ulasan via Cloudinary:** hanya gambar (JPG/JPEG/PNG/WebP ≤10 MB) dan video (MP4/MOV/WebM ≤100 MB), maks 6 berkas per ulasan, **signed upload** dari backend (secret hanya di env backend); format lain (dokumen/arsip/executable/dll.) ditolak; penghapusan/penggantian media memanggil Cloudinary Destroy dari backend.
- Bagian terkait diperbarui menyeluruh: ringkasan (1, 1.2, 1.3), metrik (2), persona/skenario/matrik hak akses (3), lingkup/asumsi/dependensi (4), daftar & spesifikasi fitur (5–6, termasuk perbaikan kondisi implementasi P2/P5/P15 yang sebelumnya tertinggal), aturan bisnis 1/2/11/20/21 dan aturan baru 28–34 (7), alur (8.1–8.9), peta rute & seluruh halaman UI termasuk 9.16 formulir ulasan (9), skenario uji T57–T66 (10), endpoint & catatan API (11), model data (12), kebutuhan non-fungsional (13), seeding ulasan (14), serta tahap B10–B11/F12–F13, risiko, dan keputusan tim 19–22 (15).

## Catatan revisi (versi 2.3)

Sepuluh keputusan hasil penajaman atas revisi 2.2 dikunci sebagai berikut (bila berbeda dengan catatan 2.2 di atas, bagian 2.3 ini yang berlaku untuk isi dokumen):

1. **Keranjang tamu dilonggarkan (1B):** tamu boleh melihat produk dan menyimpan/mengubah keranjang lokal tanpa login; login wajib saat checkout (bukan sejak tambah keranjang). P6, 9.0, 9.6, dan T18/T57 diperbarui; keranjang dipertahankan melewati login.
2. **Kunci kombinasi fulfillment × pembayaran:** tunai hanya untuk `ambil` (pick-up); `antar` (delivery) wajib pembayaran di muka (transfer manual atau online). Skema COD untuk pengantaran ditunda ke fase berikutnya hingga SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan. Mengikat P7/P16, aturan 35, keputusan 23, dan uji T67.
3. **Siklus pembayaran:** (a) pembayaran online (pick-up maupun antar) yang belum dibayar dalam 24 jam membuat pesanan otomatis dibatalkan oleh sistem dan stok dikembalikan; (b) pembayaran manual (tunai khusus pick-up atau transfer manual di muka) tidak memiliki fitur unggah bukti transfer di v2.2–2.3 — `paymentStatus` diubah toko lewat tombol **"Tandai Dibayar"** di panel toko setelah tunai diterima di kasir atau transfer masuk terverifikasi di mutasi rekening toko. Lihat P16, aturan 11/21/36, keputusan 17/24, uji T68/T69.
4. **Akun Midtrans:** tim mendaftarkan Midtrans sebagai bisnis individu dan memakainya sebagai akun **sandbox** untuk uji coba apakah Midtrans dapat dipasangkan pada role pelanggan — satu akun tim, bukan per toko dan bukan production. Onboarding per toko serta settlement production tetap di luar lingkup.
5. **Konfirmasi diterima pembeli:** pesanan `antar` berstatus `diproses` dapat diselesaikan pelanggan lewat tombol **"Pesanan diterima"** (`diproses -> selesai`, riwayat berpelaku pelanggan); `ambil` tetap ditandai selesai oleh toko saat serah-terima. Syarat ulasan `antar` mengikuti konfirmasi ini. Lihat P8, aturan 37, transisi 7.2, uji T70.
6. **Ulasan tanpa edit:** pertahankan satu ulasan aktif per item pesanan; ulasan terbit **tidak dapat diedit** — penulis hanya dapat menghapus lalu menambah baru. Balasan pemilik atas ulasan masuk fase berikutnya. Lihat P18, aturan 31/34, keputusan 21, uji T63.
7. **Moderasi ulasan AI + privasi:** pemindaian moderasi otomatis berbasis AI sebelum tayang menahan ulasan berkontak pribadi/kata kasar (tidak tayang/tidak dihitung) dengan **kotak peringatan kuning** di form agar penulis memperbaiki lalu mengirim ulang; tombol **Laporkan** tersedia pada ulasan terbit untuk pengguna login; nama pengulas tampil **tersamar** (mis. "Budi S."). Lihat P18, aturan 27/32, 9.5/9.16, uji T72.
8. **Batas media Cloudinary disesuaikan:** gambar maks 10 MB; video maks 50 MB dan 60 detik, maks 2 video per ulasan, maks 6 berkas total; bila Cloudinary belum dikonfigurasi, ulasan rating/teks tetap dapat dikirim tanpa media. Lihat P18, aturan 33, 9.16, uji T64.
9. **Nomor HP pasca-Google (OTP):** setelah menautkan/membuat akun Google, pelanggan yang nomor HP-nya kosong wajib **menambahkan dan memverifikasi nomor HP via OTP** (WhatsApp, SMS sebagai fallback, provider dikonfigurasi lewat environment) sebelum checkout/chat/ulasan — mengikuti pola aplikasi ojek/kurir. Lihat P19 (halaman baru 9.17), aturan 30, keputusan 20, uji T71.
10. **Chat: moderasi AI real-time dengan bubble gagal kirim:** setiap pesan dipindai AI; pesan terlarang gagal terkirim ke lawan bicara (tidak masuk server sebagai `ChatMessage`/kotak masuk penerima), tetapi di layar pengirim bubble tetap terlihat berstatus gagal dengan **ikon tanda seru merah di sudut kanan bawah** dan **kotak peringatan kuning sistem tepat di bawah bubble** yang menjelaskan pemblokiran otomatis demi keamanan dan perlindungan data pribadi. Lawan bicara hanya pemilik (staf belum membalas), chat dapat dibuka dari toko/produk/pesanan dan sesudah selesai, dan pesan masuk memicu notifikasi in-app. Lihat P17, aturan 25–29, 9.14, uji T50/T73.
