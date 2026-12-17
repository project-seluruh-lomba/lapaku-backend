# Flowchart dan Alur Role Pelanggan (v2.3)

Dokumen pendamping `PRD_Ratis_Role_Pelanggan_v2.md` **v2.3**. Semua diagram ditulis dengan **Mermaid** sehingga bisa dirender di GitHub, VS Code (ekstensi Mermaid), atau mermaid.live. Alur mengikuti keputusan tim pada bagian 15.3 PRD Role Pelanggan, termasuk penajaman v2.3: keranjang lokal untuk tamu, kunci kombinasi fulfillment × pembayaran, expiry online 24 jam, konfirmasi "Pesanan diterima", moderasi AI untuk chat dan ulasan, ulasan tanpa edit, serta login Google diikuti verifikasi nomor HP OTP.

Dokumen ini fokus pada apa yang dilakukan pelanggan. Keputusan admin, pemilik UMKM, dan staf hanya ditampilkan sebagai batas alur, bukan sebagai aksi yang bisa dilakukan pelanggan. Batas tanggung jawab antar role dijelaskan di bagian 2. Fitur berlabel **Could** bersifat opsional; **target** berarti backend perlu ditambah sesuai bagian 1.3 dan 11 PRD Role Pelanggan.

## Daftar diagram

| No | Diagram | Fitur PRD |
| --- | --- | --- |
| 1 | Peta navigasi halaman pelanggan | Semua |
| 2 | Batas tanggung jawab pelanggan, pemilik, staf, dan admin | Semua |
| 3 | Registrasi pelanggan | P1 |
| 4 | Login dan logout | P2 |
| 5 | Status akun pelanggan | P2, bagian 7.1 |
| 6 | Jelajah toko publik | P3 |
| 7 | Halaman toko dan detail produk | P4, P5 |
| 8 | Keranjang | P6 |
| 9 | Checkout per toko | P7 |
| 10 | Urutan interaksi pembuatan pesanan | P7 |
| 11 | Konfirmasi pesanan | P7, P8 |
| 12 | Riwayat pesanan pelanggan | P8 |
| 13 | Detail pesanan pelanggan | P8 |
| 14 | Transisi status pesanan | P8, P9, bagian 7.2 |
| 15 | Pembatalan pesanan pelanggan dan pengembalian stok | P9 |
| 16 | Pembayaran manual dan online (ringkasan) | P7, P16, bagian 8.7 PRD |
| 17 | Notifikasi pelanggan | P10 |
| 18 | Profil pelanggan, ganti kata sandi, alamat tersimpan | P11, P12, P13 (Could) |
| 19 | Pesan ulang | P14 (Could) |
| 20 | Aturan lintas alur | Semua |
| 21 | Login via Google dan verifikasi nomor HP OTP | P19 |
| 22 | Pembayaran manual "Tandai Dibayar" dan online Midtrans + kedaluwarsa 24 jam | P7, P16 |
| 23 | Konfirmasi "Pesanan diterima" (antar) | P8 |
| 24 | Chat dengan moderasi AI dan bubble gagal kirim | P17 |
| 25 | Ulasan produk, media Cloudinary, moderasi AI, dan laporkan | P18 |
| 26 | Status pembayaran | P16, bagian 7.3 PRD |

## 1. Peta navigasi halaman pelanggan

```mermaid
flowchart TD
    PUB(["Halaman publik tanpa login"]) --> BER["Beranda / Storefront"]
    PUB --> LOGIN["Login pelanggan"]
    PUB --> REG["Registrasi pelanggan"]
    BER --> TOKO["Halaman toko"]
    TOKO --> PROD["Detail produk"]
    PROD --> KER["Keranjang"]
    BER --> KER
    KER --> CO["Checkout per toko"]
    CO --> KONF["Konfirmasi pesanan"]
    LOGIN --> AREA(["Area pelanggan"])
    REG --> AREA
    KONF --> AREA
    AREA --> PES["Pesanan saya"]
    PES --> PD["Detail pesanan"]
    AREA --> NOT["Notifikasi"]
    AREA --> PR["Profil saya"]
    AREA --> CHAT["Chat pelanggan /pelanggan/chat"]
    AREA --> KER
    PR --> HP["Verifikasi HP OTP<br/>/pelanggan/profil/no-hp"]
    PD --> BAYAR["Status pembayaran online<br/>/pelanggan/pesanan/:id/pembayaran"]
    PD --> FORM["Form ulasan (pesanan selesai)<br/>/pelanggan/pesanan/:id/items/:itemId/ulasan"]
    PD --> KER
```

Catatan:

- **Halaman publik** (tanpa login): beranda/storefront `/`, halaman toko, detail produk (termasuk membaca rating dan ulasan), kategori, keranjang lokal, login, registrasi. Storefront hanya menampilkan toko `aktif`. **Halaman publik tidak berada di bawah `/pelanggan`.** Tamu boleh mengisi keranjang lokal; hanya checkout/chat/ulasan yang digerbang login.
- **Rute** mengikuti peta rute PRD bagian 9.0: `/` storefront; `/masuk` **satu halaman login bersama untuk semua role** (termasuk tombol Masuk dengan Google); `/daftar` registrasi pelanggan; `/toko/:slug`; `/toko/:slug/produk/:id`; `/keranjang`; `/pelanggan/checkout/:shopSlug`; `/pelanggan/pesanan/:id/konfirmasi`; `/pelanggan/pesanan`; `/pelanggan/pesanan/:id`; `/pelanggan/pesanan/:id/pembayaran`; `/pelanggan/pesanan/:id/items/:itemId/ulasan`; `/pelanggan/notifikasi`; `/pelanggan/profil`; `/pelanggan/profil/password` (Could); `/pelanggan/profil/no-hp` (verifikasi HP); `/pelanggan/chat`.
- **Area pelanggan** `/pelanggan/...` proteksi rute role `CUSTOMER`. Membuka rute `/pelanggan/...` tanpa token dialihkan ke `/masuk?next=<rute asal>`; setelah login kembali ke `next`. Token role lain dialihkan ke area rolenya; token pelanggan tidak bisa membuka panel admin/pemilik/staf. Menu panel toko tidak pernah muncul di area pelanggan. Akun Google tanpa HP terverifikasi diarahkan ke `/pelanggan/profil/no-hp?next=...` sebelum checkout/chat/ulasan.
- Frontend pelanggan sudah tersedia (storefront, toko, produk, keranjang, checkout, pesanan, notifikasi, profil, chat dasar) dan tersambung ke endpoint pelanggan (PRD 1.3); yang belum dibuat adalah UI alamat tersimpan (P13), tombol pesan ulang (P14), tombol Google + halaman verifikasi HP (P19, bagian 21), rating/ulasan (P18, bagian 25), opsi pembayaran online (P16, bagian 22), dan tombol konfirmasi diterima (P8, bagian 23) sebagai target 2.3.
- Saat sesi berakhir (401) atau akun dinonaktifkan, pelanggan diarahkan ke `/masuk`.

## 2. Batas tanggung jawab pelanggan, pemilik, staf, dan admin

| Aspek | Pelanggan | Pemilik UMKM | Staf/kasir | Admin |
| --- | --- | --- | --- | --- |
| Tujuan utama | Menemukan produk, memesan, memantau pesanan sendiri | Menjalankan usaha sendiri | Membantu operasional toko | Menjaga kualitas platform |
| Cakupan data | Hanya data sendiri + data publik toko `aktif` | Tokonya sendiri | Tokonya sendiri | Lintas toko (baca) |
| Asal akun | Registrasi publik pelanggan atau login Google pertama kali (lalu verifikasi HP OTP) | Registrasi publik pemilik | Dibuat pemilik | Seeding |
| Status toko | Hanya melihat; toko `aktif` yang tampil/dipesan | Mengajukan ulang bila `ditolak` | Melihat; tidak mengubah | Menyetujui, menolak, menonaktifkan, mengaktifkan |
| Produk | Melihat produk `isActive` di toko `aktif`, rating & ulasan; memasukkan keranjang lokal | Mengelola produk | Hanya melihat + sesuaikan stok | Tidak boleh mengubah |
| Stok | Melihat stok; tidak mengubah; diperiksa server saat checkout | Menyesuaikan stok | Menyesuaikan stok | Tidak boleh mengubah |
| Pesanan | Membuat; melihat miliknya; membatalkan sendiri selagi `pending`; konfirmasi "Pesanan diterima" khusus `antar` `diproses` | Memproses, menyelesaikan (`ambil` saat serah-terima), membatalkan | Memproses, menyelesaikan, membatalkan | Hanya membaca |
| Chat | Chat teks dengan pemilik setelah login; pesan terlarang gagal kirim (bubble gagal) | Membalas chat pelanggan dengan aturan moderasi AI yang sama | Tidak membalas pada versi ini | Hanya audit pelanggaran |
| Ulasan | Menulis ulasan hanya untuk item pesanan `selesai` miliknya (tanpa edit; hanya hapus), melaporkan ulasan lain; nama tampil tersamar | Hanya membaca (balasan di fase berikutnya) | Hanya membaca | Menyembunyikan ulasan melanggar |
| Keuangan | Tidak mengakses keuangan toko | Pemasukan otomatis + pengeluaran manual | Tidak mengakses | Tidak mengakses |
| Pembayaran | Manual di luar sistem (tunai khusus `ambil`/transfer di muka, tanpa unggah bukti) atau online via Midtrans sandbox (QRIS/VA); tidak menandai lunas sendiri | Menandai manual lewat "Tandai Dibayar" setelah tunai diterima/transfer terverifikasi; menerima online via webhook | Sama (panel toko) | Tidak berhubungan |
| Kontak pribadi | Data sendiri; tidak melihat data pelanggan lain; nama di ulasan tersamar | Nama + HP + alamat untuk pesanan/chat tokonya | Nama + HP + alamat untuk pesanan tokonya | Hanya nama; audit chat/ulasan |
| Notifikasi | Notifikasi pesanannya sendiri, pembayaran online/auto-batal, dan chat masuk | Pesanan baru, dibatalkan, stok menipis, status toko, ulasan baru, chat masuk | Pesanan baru tokonya | Log + monitoring |
| Endpoint | `/public/*` (termasuk ulasan publik) tanpa token; `/orders`, `/orders/me/*` (termasuk confirm-receipt), `/notifications`, `/auth/me` + OTP HP, `/customer/chat/*`, ulasan milik sendiri & laporkan dengan role `CUSTOMER` | `/owner` role `OWNER` | `/staff` role `STAFF` | `/admin` role `ADMIN` |

```mermaid
flowchart LR
    C["Pelanggan"] -->|"checkout"| ORD["Pesanan pending"]
    C -->|"batalkan selagi pending"| CAN["Pesanan dibatalkan<br/>stok kembali"]
    C -->|"konfirmasi diterima (antar diproses)"| DONE["Pesanan selesai"]
    SYS["Sistem scheduler"] -->|"online belum dibayar > 24 jam"| CAN
    ORD -->|"proses / selesai / batalkan"| SH["Pemilik / Staf toko"]
    SH -.->|"notifikasi"| C
    ORD -->|"notifikasi order_new"| SH
    AD["Admin"] -->|"aktif / nonaktif toko"| SHOP["Status Toko"]
    SHOP -->|"hanya aktif bisa dipesan"| C
    C -.->|"403 akses ditolak"| FORBID["Panel admin / owner / staff<br/>data pelanggan lain"]
```

Batas tanggung jawab:

- Pelanggan tidak dapat membuat toko, mengelola produk, mengubah stok, melihat keuangan, atau memproses pesanan orang lain; backend menolak dengan 403/404.
- `customerId` selalu diambil dari token, bukan input klien; pelanggan hanya melihat/mengubah data miliknya.
- Pelanggan memicu `pending -> dibatalkan` untuk pesanannya sendiri dan khusus `antar` memicu `diproses -> selesai` lewat konfirmasi diterima; transisi lain hanya pemilik/staf (dan auto-batal sistem untuk online >24 jam); admin tidak mengubah pesanan.
- Pembayaran manual tidak diproses sistem dan tanpa unggah bukti (`paymentStatus` diisi server `belum`, hanya toko mengubahnya lewat "Tandai Dibayar"); pembayaran online diproses Midtrans sandbox dan `paymentStatus` berubah dari webhook; pengembalian dana bukan fitur sistem.

## 3. Registrasi pelanggan (P1)

```mermaid
flowchart TD
    A(["Buka /daftar"]) --> B["Isi nama, email, nomor HP,<br/>password, konfirmasi password"]
    B --> C{"Validasi form?"}
    C -->|Tidak| C1["Error per kolom"] --> B
    C -->|Ya| D{"Konfirmasi password sama?"}
    D -->|Tidak| C1
    D -->|Ya| E["POST /auth/register-customer"]
    E --> F{"Email sudah terdaftar?"}
    F -->|Ya| F1["409: email sudah digunakan"] --> B
    F -->|Tidak| G["Transaksi: buat user CUSTOMER<br/>password hash bcrypt<br/>isActive = true"]
    G --> H["Tidak membuat toko<br/>tidak perlu verifikasi admin"]
    H --> I["Menerbitkan token JWT 8 jam"]
    I --> J(["Auto-login -> next atau storefront /"])
```

Catatan:

- Role `CUSTOMER`, email unik huruf kecil, tidak ada verifikasi email, tidak ada verifikasi admin, tidak ada pemulihan kata sandi lewat email pada versi ini.
- Tidak ada registrasi pelanggan oleh admin/pemilik/staf.
- **Kondisi implementasi:** `POST /auth/register-customer` sudah tersedia (B1). Alternatif tanpa form: login via Google (bagian 21).

## 4. Login dan logout (P2)

```mermaid
flowchart TD
    A(["Buka /masuk"]) --> B["Isi email dan password"]
    B --> C{"Validasi form?"}
    C -->|Tidak| C1["Tampilkan error validasi"] --> B
    C -->|Ya| D["POST /auth/login"]
    D --> E{"Kredensial benar?"}
    E -->|Tidak| E1["Pesan umum:<br/>Email atau password salah"]
    E1 --> E2{"Rate limit terlampaui?"}
    E2 -->|Ya| E3["Tahan sementara:<br/>terlalu banyak percobaan"]
    E2 -->|Tidak| B
    E -->|Ya| F{"Akun aktif?"}
    F -->|Tidak| F1["Pesan akun dinonaktifkan"] --> B
    F -->|Ya| G{"Role akun?"}
    G -->|CUSTOMER| H["Simpan token JWT<br/>berlaku 8 jam"]
    G -->|OWNER| H1["Arahkan ke panel pemilik"]
    G -->|STAFF| H2["Arahkan ke panel staf"]
    G -->|ADMIN| H3["Arahkan ke login admin"]
    H --> HP{"Akun Google dan HP<br/>belum terverifikasi?"}
    HP -->|Ya| HP1["Arahkan verifikasi HP OTP<br/>/pelanggan/profil/no-hp?next=..."] --> I
    HP -->|Tidak| I{"Tujuan setelah login?"}
    I -->|Checkout tertunda| J(["Kembali ke next / checkout"])
    I -->|Lainnya| K(["next atau beranda /"])
    K --> L["Klik Logout"]
    J --> L
    L --> M["Hapus token dari frontend<br/>keranjang lokal tidak dihapus"] --> A
    K --> T{"Token kedaluwarsa<br/>atau respons 401?"}
    T -->|Ya| T1["Arahkan ke login<br/>pesan sesi berakhir"] --> A
    K --> U{"Akun dinonaktifkan admin<br/>saat sesi berjalan?"}
    U -->|Ya| U1["401/403 pada permintaan berikutnya<br/>arahkan ke login"] --> A
```

Catatan:

- **Satu halaman login bersama `/masuk` untuk semua role**; tujuan panel ditentukan role (pelanggan ke `next` atau `/`, role lain ke area rolenya). Pengguna yang sudah login membuka `/masuk` dialihkan. Bila datang dari rute `/pelanggan/...`, dialihkan `/masuk?next=<rute asal>`. Pendaftaran pelanggan di `/daftar`.
- Pelanggan yang belum login tetap bisa menelusuri toko, membaca rating/ulasan, dan mengisi keranjang lokal; login wajib untuk checkout, pesanan, notifikasi, profil, chat, dan ulasan. Akun Google tanpa HP terverifikasi diarahkan ke verifikasi HP sebelum `next` transaksi (bagian 21).
- **Kondisi implementasi:** `POST /auth/login` sudah mengizinkan role `CUSTOMER` (B1); `POST /auth/google` adalah target (B10, bagian 21).
- Rate limit login 10 percobaan per menit per alamat IP; token JWT 8 jam; status akun diperiksa pada setiap permintaan; token pelanggan tidak bisa membuka panel lain.

## 5. Status akun pelanggan

```mermaid
stateDiagram-v2
    [*] --> aktif: Registrasi pelanggan
    aktif --> nonaktif: Admin menonaktifkan
    nonaktif --> aktif: Admin mengaktifkan kembali
```

| Status akun | Dampak |
| --- | --- |
| `aktif` | Pelanggan dapat login, checkout, membatalkan, melihat pesanan, notifikasi, profil. Akun Google `aktif` yang HP-nya belum terverifikasi dapat login dan melihat halaman publik/keranjang, tetapi transaksi (checkout/chat/ulasan) terkunci sampai OTP HP selesai (bagian 21). |
| `nonaktif` | Tidak dapat login; token lama ditolak pada permintaan berikutnya; data pesanan tetap tersimpan; menelusuri toko publik tetap bisa tanpa token. |

Catatan:

- Hanya admin yang dapat menonaktifkan/mengaktifkan akun pelanggan; pelanggan tidak bisa mengaktifkan dirinya sendiri.
- Akun tidak dihapus permanen; riwayat pesanan dan snapshot tetap utuh.
- Menonaktifkan akun pelanggan tidak otomatis membatalkan pesanan `pending` atau mengubah status toko.

## 6. Jelajah toko publik (P3)

```mermaid
flowchart TD
    A(["Buka beranda / storefront"]) --> B["GET /public/shops<br/>q, page, limit"]
    B --> C{"Ada hasil?"}
    C -->|Tidak| C1["Pesan kosong + reset filter"]
    C -->|Ya| D["Grid kartu toko<br/>foto, nama, deskripsi,<br/>jumlah produk"]
    D --> E["Pencarian q nama toko / deskripsi<br/>tidak peka huruf"]
    E --> B
    D --> F["Pagination default 10, maksimal 50<br/>urut terbaru + jumlah hasil"]
    F --> B
    D --> G["GET /public/categories<br/>kategori aktif -> filter produk"]
    G --> B
    D --> H["Klik Lihat toko"]
    H --> I(["Halaman toko /toko/:slug"])
    B --> SHOP{"Status toko"}
    SHOP -->|aktif| D
    SHOP -->|pending / ditolak / nonaktif| C1
```

Catatan:

- Tidak perlu login. Hanya toko `aktif` tampil; slug toko tidak `aktif` -> 404.
- State loading, kosong, error + Coba lagi; saat backend cold start tampilkan kerangka + "Menyiapkan data, mohon tunggu".
- Filter kategori pada daftar toko memakai query `category` pada `GET /public/shops` (sudah tersedia); filter kategori produk juga ada di halaman toko (P4).
- **(Could, P15)** Pencarian produk lintas toko: tab "Toko | Produk"; hanya produk `isActive` dari toko `aktif`; keranjang tetap per toko; endpoint `GET /public/products` (`q`, `category`, `page`, `limit`) sudah tersedia (kolom rating target 2.3); tanpa P15 pencarian hanya di dalam toko. Kartu produk menampilkan rating agregat bila ada (bagian 7).

## 7. Halaman toko dan detail produk (P4, P5)

```mermaid
flowchart TD
    A(["Buka /toko/:slug"]) --> B["GET /public/shops/:slug"]
    B --> C{"Toko ditemukan dan aktif?"}
    C -->|Tidak| C1["404 ramah"]
    C -->|Ya| D["Header toko: foto, nama, slug,<br/>deskripsi, alamat, HP publik toko"]
    D --> E["Katalog produk isActive<br/>kategori, harga Rupiah, stok, satuan"]
    E --> E1["Kartu produk: rating agregat<br/>satu desimal + jumlah ulasan<br/>atau Belum ada penilaian"]
    E --> F["Pencarian nama + filter kategori + urutan<br/>di UI"]
    E --> G{"Stok?"}
    G -->|stok <= minStock| G1["Badge Stok menipis"]
    G -->|stok = 0| G2["Badge Stok habis<br/>tidak bisa dipesan"]
    G -->|cukup| G3["Tambah ke keranjang"]
    G1 --> G3
    E --> H["Buka detail produk"]
    H --> I(["Detail produk: foto, nama, kategori,<br/>harga, stok, minStock, deskripsi, toko"])
    I --> J["Pilih jumlah 1..min(99, stok)"]
    J --> G3
    I --> K["Pesan sekarang<br/>tambah ke keranjang lokal -> checkout"]
    K --> G3
    I --> R["Ringkasan rating + daftar ulasan publik<br/>nama tersamar, media gambar/video<br/>GET /public/products/:id/reviews"]
    R --> R1{"Mau chat / tulis ulasan?"}
    R1 -->|Tamu| R2["Arahkan login ?next=..."]
    R1 -->|Login, belum syarat| R3["Penjelasan syarat tampil"]
    R1 -->|Login + pesanan selesai| R4["Form ulasan (bagian 25)"]
```

Catatan tambahan bagian 7:

- Rating agregat (`ratingAvg` satu desimal + `ratingCount`) dan ulasan produk dapat dibaca **tanpa login**; tombol chat dan tulis ulasan sebagai tamu mengarahkan ke login, sedangkan tambah ke keranjang berhasil ke keranjang lokal.

Catatan:

- Produk nonaktif tidak tampil; produk stok 0 tetap tampil dengan badge tetapi tidak bisa ditambahkan; toko tidak `aktif` tidak menerima pesanan.
- Kontak pemilik pribadi dan data keuangan tidak tampil; yang tampil hanya data publik toko.
- Harga adalah harga saat ditampilkan; checkout menghitung ulang harga dan stok server-side.

## 8. Keranjang (P6)

```mermaid
flowchart TD
    A(["Tambah produk ke keranjang"]) --> B["Simpan lokal perangkat<br/>localStorage; tanpa login"]
    B --> C["Validasi jumlah 1..99 per produk<br/>tidak melebihi stok terakhir diketahui"]
    C --> D["Kelompokkan per toko"]
    D --> E["Keranjang"]
    E --> F["Ubah jumlah +/- / hapus / kosongkan"]
    F --> E
    E --> G{"Produk masih dijual?<br/>stok cukup? toko aktif?"}
    G -->|Tidak| G1["Tandai + tidak bisa dipesan"]
    G -->|Ya| H["Total per toko = Σ jumlah x harga"]
    H --> I["Checkout per toko"]
    I --> J{"Sudah login CUSTOMER?"}
    J -->|Tidak| K["Login / registrasi -> kembali ke checkout"] --> I
    J -->|Ya| L(["Checkout P7"])
    E --> M{"Keranjang kosong?"}
    M -->|Ya| M1["Ajakan belanja"]
    E --> N["Badge jumlah item di header"]
    N --> E
```

Catatan:

- Satu pesanan satu toko; keranjang multi-toko menjadi pesanan terpisah per toko.
- Produk duplikat menambah jumlah pada entri yang sama; total **dihitung ulang server** saat checkout; harga terbaru dipakai; tidak ada ongkir/promo pada versi ini.
- Perubahan harga setelah masuk keranjang tidak mengikat; validasi ulang saat checkout.
- Grup keranjang toko dikosongkan setelah checkout toko itu sukses; keranjang bertahan saat reload; tidak tersinkron antar perangkat.
- Rute `/keranjang`, bisa dibuka dan diisi tanpa login (termasuk tamu); login wajib checkout (akun Google juga wajib HP terverifikasi, bagian 21); keranjang lokal tidak dihapus saat login/logout. Saran penyimpanan: kunci `ratis_cart_v1`, objek per `shopSlug` berisi `shopName` + `items` (`productId`, `name`, `price`, `quantity`, `photoUrl`, `stock`, `stockUnit`).

## 9. Checkout per toko (P7)

Rute: `/pelanggan/checkout/:shopSlug`.

```mermaid
flowchart TD
    A(["Checkout satu toko"]) --> B{"Login CUSTOMER aktif?<br/>Akun Google: HP terverifikasi?"}
    B -->|Tidak| B1["Arahkan login / registrasi<br/>atau verifikasi HP OTP<br/>kembali ke checkout (next)"] --> B
    B -->|Ya| C["Ringkasan item + total per toko"]
    C --> D{"Toko aktif + minimal satu produk?"}
    D -->|Tidak| D1["Pesanan tidak dibuat"] --> C
    D -->|Ya| E["Pilih tujuan fulfillment"]
    E -->|ambil| F["Ambil di tempat<br/>tanpa alamat"]
    E -->|antar| G["Alamat wajib 10-300 karakter<br/>bayar di muka wajib"]
    F --> H["Catatan opsional"]
    G --> H
    H --> I{"Metode + tujuan sah?<br/>Tunai hanya ambil"}
    I -->|ambil + Tunai| I1["Bayar tunai di kasir<br/>manual di luar sistem"]
    I -->|Transfer manual| I2["Transfer di muka ke rekening toko<br/>tanpa unggah bukti di Ratis"]
    I -->|Online| I3["Midtrans Snap sandbox<br/>QRIS / VA bank, batas 24 jam"]
    I -->|antar + Tunai (COD)| I4["Tidak ditawarkan<br/>ditolak 400"] --> H
    I1 --> J["Data penerima: nama + HP akun<br/>tampil, snapshot disimpan"]
    I2 --> J
    I3 --> J
    J --> K["Tinjau ringkasan + konfirmasi"]
    K --> L["POST /orders"]
    L --> M{"Validasi server + stok + harga + toko<br/>dalam satu transaksi?"}
    M -->|Tidak| M1["400 / 409 + pesan<br/>keranjang diperbarui; pesanan tidak dibuat"] --> C
    M -->|Ya| N["Buat pesanan pending<br/>kode RTS-YYYYMMDD-XXXX; total integer rupiah<br/>paymentStatus: manual=belum, online=menunggu"]
    N --> O["Snapshot customerName/customerPhone<br/>+ productName/unitPrice"]
    O --> P["Kurangi stok sekali + stock_movements OUT"]
    P --> Q["Riwayat status pending oleh pelanggan"]
    Q --> R["Notifikasi order_new ke pemilik + staf aktif"]
    R --> S["Notifikasi konfirmasi ke pelanggan"]
    S --> T["Kosongkan grup keranjang toko"]
    T --> U{"Metode Online?"}
    U -->|Ya| U1["Buat transaksi Snap sandbox<br/>tampilkan Bayar sekarang (QRIS/VA)<br/>peringatan batas 24 jam"] --> U2(["Konfirmasi pesanan (bagian 11)"])
    U -->|Tidak| U2
    K --> V["Tombol kirim loading + nonaktif<br/>anti double-submit"]
```

Catatan:

- `customerId` dari token; `shopSlug`, `productId` dipakai; total dan harga dihitung server; jumlah 1..99 per produk; satu pesanan satu toko.
- `fulfillment`: `ambil` (default backend) atau `antar`; alamat wajib bila `antar`; `note` opsional; `paymentMethod` default backend "Transfer Bank". **Kunci kombinasi:** `Tunai` hanya `ambil`; `antar` wajib di muka (`Transfer Bank` manual atau `Online`); COD `antar` ditolak/ditunda sampai SOP pengantaran, area layanan, dan rekonsiliasi kurir ditetapkan. `paymentStatus` awal diisi server (`belum` manual / `menunggu` online), tidak dikirim klien.
- **Kondisi implementasi:** `CreateOrderDto` sudah lengkap (`shopSlug`, `items`, `fulfillment`, `address`, `note`, `paymentMethod` Tunai/Transfer Bank). Nilai `Online` Midtrans sandbox, validasi kombinasi, dan auto-batal 24 jam adalah target 2.3 (bagian 22). **`paymentStatus` TIDAK dikirim klien** (ditolak 400).
- **Tidak ada partial success**; stok diperiksa ulang dalam transaksi; klik ganda ditahan; notifikasi tidak menambah pesanan.
- Pembayaran manual tidak diproses sistem dan tanpa unggah bukti (toko menandai lewat "Tandai Dibayar", bagian 22); pembayaran online diproses Midtrans sandbox; `pending` tidak berarti lunas.

## 10. Urutan interaksi pembuatan pesanan

```mermaid
sequenceDiagram
    actor C as Pelanggan
    participant FE as Frontend Pelanggan
    participant BE as Backend NestJS
    participant DB as Database

    C->>FE: Keranjang -> checkout toko + isi tujuan + konfirmasi
    FE->>BE: POST /orders (Bearer token CUSTOMER)
    BE->>DB: Cek role CUSTOMER + akun aktif
    BE->>DB: Cek toko aktif + produk valid + stok cukup
    BE->>DB: Transaksi: buat order pending + snapshot + riwayat
    BE->>DB: Kurangi stok + stock_movements OUT
    BE->>DB: Buat kode unik RTS-YYYYMMDD-XXXX
    BE->>DB: Notifikasi toko + konfirmasi pelanggan
    DB-->>BE: Commit sukses
    BE-->>FE: 201 pesanan + item + kode
    FE->>C: Konfirmasi pesanan + instruksi bayar sesuai metode
    opt Metode Online (sandbox)
        BE->>BE: Buat transaksi Snap QRIS/VA, paymentStatus=menunggu
        BE-->>FE: snapToken/redirectUrl + batas 24 jam
    end
    alt Stok tidak cukup / produk tidak valid / kombinasi bayar tidak sah
        BE-->>FE: 409 / 400
        FE->>C: Error + muat ulang keranjang; pesanan tidak dibuat
    end
    alt Toko tidak aktif
        BE-->>FE: 409
        FE->>C: Pesan; pesanan tidak dibuat
    end
```

Catatan: `GET /orders/me/:id` dan `GET /orders/me` sudah tersedia dan dipakai halaman konfirmasi, detail, dan riwayat.

## 11. Konfirmasi pesanan

```mermaid
flowchart TD
    A(["Pesanan pending dibuat"]) --> B["Tampilkan kode pesanan RTS-..."]
    B --> C["Status pending + nama toko"]
    C --> D["Item + total Rupiah"]
    D --> E["Tujuan / alamat + catatan"]
    E --> F["Metode pembayaran + paymentStatus"]
    F --> G{"Metode pembayaran?"}
    G -->|Tunai (ambil)| G1["Bayar tunai di kasir saat pengambilan"]
    G -->|Transfer manual| G2["Bayar di muka ke rekening toko<br/>di luar sistem; toko Tandai Dibayar"]
    G -->|Online| G3["Bayar sekarang via Snap Midtrans<br/>QRIS/VA; batas 24 jam"]
    G1 --> H["Kontak toko bila tersedia"]
    G2 --> H
    G3 --> H
    H --> I["Tombol Lihat pesanan / Kembali belanja"]
    I --> J(["Pesanan saya / Detail pesanan"])
```

Catatan: pembayaran manual tidak diverifikasi/diproses sistem dan tanpa unggah bukti (toko menandai lewat panelnya); pembayaran online sandbox berubah lewat webhook Midtrans; pelanggan menunjukkan kode pesanan ke toko bila diperlukan; perubahan `paymentStatus` tidak mengubah status pesanan. Detail di bagian 22.

## 12. Riwayat pesanan pelanggan (P8)

```mermaid
flowchart TD
    A(["Pesanan saya"]) --> B["GET /orders/me<br/>hanya customerId dari token"]
    B --> C["Filter status pending/diproses/selesai/dibatalkan<br/>rentang tanggal + pencarian kode + pagination 10"]
    C --> D{"Ada hasil?"}
    D -->|Tidak| D1["Pesan kosong + reset filter"]
    D -->|Ya| E["Kartu/tabel: kode, tanggal WIB, toko,<br/>jumlah item, total, badge status"]
    E --> F["Urut terbaru + jumlah hasil"]
    F --> B
    E --> G["Buka detail pesanan"]
    G --> H(["Detail pesanan (bagian 13)"])
```

Catatan: hanya pesanan milik pelanggan; pesanan orang lain 403/404; nominal Rupiah; waktu WIB; snapshot produk tetap tampil walau produk diedit/dihapus toko.

## 13. Detail pesanan pelanggan (P8)

```mermaid
flowchart TD
    A(["Buka detail pesanan /orders/me/:id"]) --> B["Kode, tanggal, toko, status"]
    B --> C["Tujuan, alamat, catatan"]
    C --> D["Metode pembayaran + paymentStatus"]
    D --> E["Item snapshot: nama, jumlah,<br/>harga satuan, subtotal + total"]
    E --> F["Timeline riwayat status:<br/>dari, ke, waktu, catatan/alasan, pelaku"]
    F --> G["completedAt / cancelledAt + cancelReason"]
    G --> H{"Status?"}
    H -->|pending| I["Tombol Batalkan -> bagian 15"]
    H -->|diproses| J{"Fulfillment antar?"}
    J -->|Ya| J1["Tombol Pesanan diterima<br/>-> bagian 23 -> selesai"]
    J -->|Tidak (ambil)| J2["Menunggu toko menandai<br/>serah-terima selesai"]
    H -->|selesai| K["Tombol Beri ulasan per item<br/>atau Sudah diulas + Hapus"]
    H -->|dibatalkan| K2["Hanya baca"]
    I --> L(["Pesanan dibatalkan"])
```

Catatan:

- Konflik status (409) -> pesan + muat ulang detail; pesanan orang lain -> 403/404.
- Tidak ada tombol ubah item/total; `dibatalkan` menampilkan alasan bila ada; `selesai`/`dibatalkan` final.
- Pesan ulang (Could) hanya jika produk masih ada, `isActive`, toko `aktif`, stok cukup; harga terbaru; pesanan lama tidak berubah.
- Khusus `antar` `diproses`, tombol **"Pesanan diterima"** memicu `diproses -> selesai` dari pelanggan (bagian 23) dan membuka ulasan; pembayaran online yang belum lunas menampilkan tombol "Bayar sekarang" dengan sisa batas 24 jam (bagian 22).

## 14. Transisi status pesanan

```mermaid
stateDiagram-v2
    [*] --> pending: Pelanggan checkout
    pending --> diproses: Pemilik atau staf memproses
    pending --> dibatalkan: Pelanggan membatalkan pesanannya sendiri
    pending --> dibatalkan: Pemilik atau staf membatalkan + alasan wajib
    pending --> dibatalkan: Sistem auto-batal online >24 jam belum dibayar
    diproses --> selesai: Pemilik/staf menyelesaikan (ambil serah-terima)
    diproses --> selesai: Pelanggan konfirmasi Pesanan diterima (antar)
    diproses --> dibatalkan: Pemilik atau staf membatalkan + alasan wajib
    selesai --> [*]
    dibatalkan --> [*]
```

| Transisi | Pemicu | Pelanggan bisa? | Efek stok | Efek keuangan |
| --- | --- | --- | --- | --- |
| (baru) -> `pending` | Pelanggan checkout | Ya | Dikurangi sekali | Tidak ada |
| `pending` -> `diproses` | Pemilik/staf | Tidak | Tidak berubah | Tidak ada |
| `pending` -> `dibatalkan` | **Pelanggan (sendiri)**, pemilik, staf, **sistem (online >24 jam)** | **Ya, hanya `pending`** | Dikembalikan sekali | Tidak ada pemasukan |
| `diproses` -> `selesai` | Pemilik/staf (`ambil`); **pelanggan pemilik khusus `antar`** | **Ya, khusus konfirmasi diterima `antar`** | Tidak berubah | Pemasukan otomatis untuk toko |
| `diproses` -> `dibatalkan` | Pemilik/staf | Tidak | Dikembalikan sekali | Tidak ada pemasukan |

Catatan:

- Transisi di luar tabel ditolak dengan 409; `selesai` dan `dibatalkan` final.
- **Alasan pembatalan tidak wajib untuk pelanggan** (maksimal 300 karakter); wajib 10-300 karakter untuk pemilik/staf.
- Stok dikurangi saat pesanan dibuat; dikembalikan tepat satu kali saat `dibatalkan`; tidak berubah saat `diproses`/`selesai`; tidak pernah negatif.
- `selesai` membuat satu pemasukan otomatis untuk toko; **pelanggan tidak melihat keuangan toko**; `dibatalkan` tidak membuat pemasukan. Pembayaran manual di luar sistem (toko menandai "Tandai Dibayar"); pembayaran online sandbox lewat webhook tidak mengubah status pesanan (bagian 22).

## 15. Pembatalan pesanan pelanggan dan pengembalian stok (P9)

```mermaid
flowchart TD
    A(["Buka detail pesanan sendiri"]) --> B{"Status pending?"}
    B -->|Tidak| B1["409: pesanan final / tidak bisa dibatalkan"]
    B -->|Ya| C{"Pesanan milik pelanggan?"}
    C -->|Tidak| C1["403 / 404"]
    C -->|Ya| D["Klik Batalkan"]
    D --> E["Dialog konfirmasi<br/>alasan OPSIONAL maksimal 300 karakter"]
    E --> F["PATCH /orders/me/:id/cancel"]
    F --> G{"Status masih pending + masih miliknya?"}
    G -->|Tidak| G1["409 / 403 / 404<br/>muat ulang detail"]
    G -->|Ya| H["Transaksi: status dibatalkan<br/>+ cancelledAt + cancelReason + riwayat"]
    H --> I{"Produk item masih ada?"}
    I -->|Ya| J["Kembalikan stok sekali<br/>+ stock_movements IN"]
    I -->|Produk dihapus| K["Lewati item"]
    J --> L["Tidak membuat pemasukan keuangan"]
    K --> L
    L --> M["Notifikasi pembatalan ke pemilik + staf"]
    M --> N(["Pesanan dibatalkan<br/>stok kembali tepat sekali"])
    N --> O["Klik ganda / pembatalan ulang<br/>tidak mengembalikan stok dua kali"]
```

Catatan:

- Pembatalan pelanggan hanya selagi `pending`; setelah `diproses` pelanggan tidak bisa membatalkan; `selesai`/`dibatalkan` final.
- **Pengembalian stok tepat satu kali untuk item yang produknya masih ada**; item produk yang sudah dihapus toko dilewati; transaksi database; tidak ada pemasukan.
- **Kondisi implementasi:** `PATCH /orders/me/:id/cancel` sudah tersedia (B4). Auto-batal sistem untuk pesanan online lewat 24 jam adalah target 2.3 (B8, bagian 22) dengan pengembalian stok dan riwayat beraktor sistem yang sama.
- Pembatalan pelanggan pada pesanan online yang belum dibayar meng-expire/cancel transaksi Midtrans; yang sudah `dibayar`, refund dilakukan manual lewat dashboard Midtrans di luar sistem (PRD P9/P16).

## 16. Pembayaran manual dan online (ringkasan; detail di bagian 22)

```mermaid
flowchart TD
    A(["Pesanan pending dibuat"]) --> B{"Metode pembayaran?"}
    B -->|Tunai<br/>hanya ambil| C1["Bayar tunai di kasir<br/>manual di luar sistem"]
    B -->|Transfer manual<br/>di muka| C2["Transfer ke rekening toko<br/>di luar sistem, tanpa unggah bukti"]
    B -->|Online sandbox| C3["Bayar via Snap Midtrans<br/>QRIS / VA bank"]
    C1 --> D["Toko tekan Tandai Dibayar<br/>setelah tunai diterima"]
    C2 --> D2["Toko tekan Tandai Dibayar<br/>setelah transfer terverifikasi di mutasi"]
    C3 --> E{"Webhook Midtrans<br/>signature valid?"}
    E -->|Ya, settlement| F["paymentStatus = dibayar<br/>idempoten + notifikasi"]
    E -->|Tidak| F1["Status tidak berubah"]
    D --> G["paymentStatus = dibayar hanya catatan"]
    D2 --> G
    F --> H["PaymentStatus TIDAK mengubah<br/>status pesanan"]
    G --> H
    H --> I{"Alur pesanan oleh toko / pelanggan"}
    I -->|diproses| J["Status diproses"]
    I -->|selesai: ambil oleh toko<br/>antar oleh konfirmasi pembeli| K["Status selesai + pemasukan otomatis untuk toko"]
    J --> K
    I -->|dibatalkan| L["Status dibatalkan + stok kembali"]
    C3 -.->|"belum dibayar > 24 jam<br/>hanya pending"| M["AUTO-BATAL SISTEM<br/>stok kembali + transaksi di-expire"]
    M --> L
```

Catatan: `paymentStatus` tidak dikirim pelanggan; server mengisinya `belum` (manual) atau `menunggu` (online); manual hanya diubah toko lewat **"Tandai Dibayar"**, online hanya lewat webhook Midtrans sandbox yang signature-nya valid. `pending` tidak berarti lunas; **perubahan `paymentStatus` tidak memicu perubahan status pesanan**; nilai status pembayaran mengikuti PRD 7.3 (bagian 26 di bawah). Pengembalian dana bukan fitur sistem (refund online manual lewat dashboard Midtrans). Diagram rinci pembayaran, webhook, dan auto-batal 24 jam ada di bagian 22.

## 17. Notifikasi pelanggan (P10)

```mermaid
flowchart TD
    A["Kejadian pesanan pelanggan"] --> B{"Jenis"}
    B -->|Pesanan dibuat| C["Konfirmasi ke pelanggan"]
    B -->|Pesanan diproses| D["Notifikasi ke pelanggan"]
    B -->|Pesanan selesai| E["Notifikasi ke pelanggan"]
    B -->|Pesanan dibatalkan| F["Notifikasi ke pelanggan<br/>+ alasan bila ada"]
    B -->|Pembayaran online dibayar| F1["Notifikasi pembayaran berhasil"]
    B -->|Auto-batal online >24 jam| F2["Notifikasi pesanan dibatalkan sistem<br/>stok kembali"]
    B -->|Chat masuk baru| F3["Notifikasi chat dari pemilik"]
    C --> G["notifications userId = customerId<br/>isRead = false"]
    D --> G
    E --> G
    F --> G
    F1 --> G
    F2 --> G
    F3 --> G
    G --> H["Badge lonceng bertambah"]
    H --> I{"Aksi"}
    I -->|Dropdown| J["5 notifikasi terbaru + Lihat semua"]
    I -->|Halaman| K["Daftar lengkap + filter belum dibaca"]
    J --> L["Klik -> tandai dibaca -> buka pesanan"]
    K --> L
    K --> M["Tandai satu / semua dibaca"]
    L --> N["Badge berkurang"]
    M --> N
    L --> O{"Pesanan masih ada?"}
    O -->|Tidak| P["Arahkan ke daftar pesanan"]
    O -->|Ya| Q(["Detail pesanan"])
```

Catatan:

- Notifikasi **hanya di dalam aplikasi**; tidak ada email/WhatsApp.
- Polling berkala (mis. 30 detik) + saat tab kembali aktif; tidak membebani server; tidak ada duplikat.
- Pelanggan hanya menerima notifikasi pesanannya sendiri; tidak ada notifikasi toko/admin; data tidak bocor antar pelanggan.
- **Kondisi implementasi:** notifikasi pelanggan + endpoint `/notifications...` sudah tersedia (B5). Tambahan target 2.3: notifikasi pembayaran online berhasil, auto-batal 24 jam, dan chat masuk (bagian 22/24).

## 18. Profil pelanggan, ganti kata sandi, alamat tersimpan

### 18.1 Profil pelanggan (P11)

```mermaid
flowchart TD
    A(["Buka Profil saya"]) --> B["GET /auth/me"]
    B --> C["Nama, email, HP, role CUSTOMER,<br/>metode login, status verifikasi HP,<br/>status akun, tanggal daftar"]
    C --> D{"Akun Google dan HP<br/>belum terverifikasi?"}
    D -->|Ya| D1["Kartu Lengkapi nomor HP<br/>-> verifikasi OTP (bagian 21)"] --> C
    D -->|Tidak| D2["Ubah nama + nomor HP"] --> E{"Validasi?"}
    E -->|Tidak| E1["400: error per kolom"] --> D
    E -->|Ya| F["PATCH /auth/me"]
    F --> G["Tersimpan<br/>pesanan lama tidak berubah"]
    C --> H["Tidak bisa ubah role / status / toko"]
    C --> I["Logout"]
```

Catatan: pelanggan hanya bisa membaca/mengubah profil sendiri; perubahan nama/HP tidak mengubah snapshot `customerName`/`customerPhone` pada pesanan lama; email read-only (tidak diubah pelanggan); akun Google-only tidak memiliki ganti kata sandi lokal (bagian 21); **kondisi implementasi:** `GET /auth/me`, `PATCH /auth/me`, dan `PATCH /auth/me/password` sudah tersedia (B6); status `phoneVerifiedAt` + OTP adalah target 2.3 (B10).

### 18.2 Ganti kata sandi (P12, Could)

```mermaid
flowchart TD
    A(["Klik Ganti kata sandi"]) --> B["Isi password lama, baru, konfirmasi"]
    B --> C{"Validasi + konfirmasi sama?"}
    C -->|Tidak| C1["400: error per kolom"] --> B
    C -->|Ya| D["PATCH /auth/me/password"]
    D --> E{"Password lama cocok?"}
    E -->|Tidak| E1["400: password lama salah"] --> B
    E -->|Ya| F{"Password baru sama dengan lama?"}
    F -->|Ya| F1["400: pilih password baru"] --> B
    F -->|Tidak| G["Simpan hash bcrypt baru"]
    G --> H(["Toast sukses; form dikosongkan"])
```

### 18.3 Alamat tersimpan (P13, Could)

```mermaid
flowchart TD
    A(["Profil saya -> Alamat"]) --> B["Daftar alamat tersimpan"]
    B --> C["Tambah / ubah / hapus / pilih default"]
    C --> D["Pilih alamat -> isi kolom checkout antar"]
    B --> E["Hanya pemiliknya bisa akses"]
    E --> F["Alamat lain hanya terlihat pada pesanan yang dibuat"]
```

Catatan: model `CustomerAddress` dan endpoint `/me/addresses` sudah tersedia di backend (P13); UI profil alamat tersimpan belum dibuat pada frontend.

## 19. Pesan ulang (P14, Could)

```mermaid
flowchart TD
    A(["Detail pesanan sendiri"]) --> B["Klik Pesan ulang"]
    B --> C{"Produk masih ada + isActive + toko aktif + stok cukup?"}
    C -->|Tidak| C1["Tidak bisa; tampilkan alasan"]
    C -->|Ya| D["Tambah item ke keranjang toko yang sama"]
    D --> E["Harga memakai harga TERBARU"]
    E --> F["Pesanan lama tidak berubah"]
    F --> G(["Keranjang -> checkout"])
```

## 20. Aturan lintas alur

- Endpoint publik storefront `/public/*` tanpa token; endpoint pelanggan memerlukan JWT role `CUSTOMER`; `isActive` diperiksa pada setiap permintaan; token pelanggan mendapat 403 di endpoint admin/owner/staff.
- `customerId` selalu diambil dari token, bukan input klien; pelanggan hanya melihat/mengubah data sendiri; data pelanggan lain 403/404; kontak pribadi tidak tampil ke publik.
- Pelanggan tidak dapat mengelola toko, produk, stok, keuangan, kategori, staf, atau status toko; tidak ada registrasi pelanggan oleh role lain; akun tidak dihapus permanen.
- Registrasi pelanggan publik tanpa verifikasi admin; email unik huruf kecil; password bcrypt 8-72 karakter; rate limit login 10/menit/IP; token JWT 8 jam; 401 sesi berakhir.
- Menelusuri toko/produk tanpa login; hanya toko `aktif` tampil/dipesan; hanya produk `isActive` dapat dipesan; toko `nonaktif` tidak menerima pesanan baru; produk stok 0 tidak bisa dipesan.
- Keranjang lokal tanpa login; grup per toko; jumlah 1..99 per produk; login wajib checkout; **satu pesanan satu toko**; total dihitung server.
- Checkout: validasi ulang harga, stok, status toko dalam transaksi; membuat `pending`; kode `RTS-YYYYMMDD-XXXX`; total integer rupiah; snapshot `customerName`, `customerPhone`, `productName`, `unitPrice`; anti double-submit; tidak ada partial success.
- `fulfillment` `ambil`/`antar`; alamat wajib bila `antar`; catatan opsional. **Kunci kombinasi:** `Tunai` hanya `ambil`; `antar` wajib bayar di muka (transfer manual atau online); COD ditunda sampai SOP pengantaran/area layanan/rekonsiliasi kurir ditetapkan. `paymentStatus` diisi server (`belum` manual / `menunggu` online), tidak dikirim klien; manual hanya diubah toko lewat "Tandai Dibayar" (tanpa unggah bukti), online hanya lewat webhook Midtrans sandbox; **perubahan `paymentStatus` tidak mengubah status pesanan**; tidak ada pemasukan pelanggan.
- Stok dikurangi sekali saat pesanan dibuat; dikembalikan tepat satu kali saat `dibatalkan`; tidak berubah saat `diproses`/`selesai`; tidak pernah negatif; transaksi database; item produk yang dihapus dilewati saat kembali stok.
- Transisi pesanan hanya `pending -> diproses`, `pending -> dibatalkan` (pelanggan/pemilik/staf/sistem auto-batal online >24 jam), `diproses -> selesai` (toko; khusus `antar` juga pelanggan lewat "Pesanan diterima"), `diproses -> dibatalkan`; lainnya 409; `selesai`/`dibatalkan` final.
- **Pelanggan memicu `pending -> dibatalkan` untuk pesanannya sendiri selagi `pending`**; alasan tidak wajib untuk pelanggan (<=300); wajib 10-300 untuk pemilik/staf; `cancelledAt` + `cancelReason`; tidak ada pembatalan pelanggan setelah `diproses`; tidak ada pengembalian dana otomatis.
- `selesai` membuat satu pemasukan otomatis untuk toko; `dibatalkan` tidak; **pelanggan tidak melihat keuangan toko**.
- Notifikasi pelanggan hanya di dalam aplikasi; pemicu pesanan dibuat/diproses/selesai/dibatalkan (termasuk auto-batal), pembayaran online berhasil, dan chat masuk; badge; tandai dibaca; polling; tidak ada email/WhatsApp untuk notifikasi pesanan (OTP WhatsApp hanya untuk verifikasi HP, bagian 21).
- Profil pelanggan hanya data sendiri; ganti nama/HP tidak mengubah snapshot pesanan lama; ganti kata sandi (Could); alamat tersimpan (Could); pesan ulang (Could) tidak mengubah pesanan lama.
- Format respons `{ data, meta }`, `meta { page, limit, total }`; error `{ statusCode, message, errors }`; kode 400/401/403/404/409/429; DTO `whitelist` + `forbidNonWhitelisted`; global prefix `/api`.
- Nominal integer rupiah; waktu UTC disimpan + WIB ditampilkan; bahasa Indonesia; format konsisten dengan panel lain; responsif 390 px; state loading/kosong/error; toast; dialog konfirmasi aksi berisiko.
- Catatan kondisi implementasi di bagian 1.3 PRD Role Pelanggan dan bagian 11 PRD Role Pelanggan (`PRD_Ratis_Role_Pelanggan_v2.md`): backend B1–B7 selesai (login/registrasi CUSTOMER, DTO checkout lengkap, riwayat/detail/batalkan pesanan pelanggan, notifikasi pelanggan, profil, `GET /public/products`, alamat tersimpan, pesan ulang). Yang masih target 2.3: Midtrans sandbox + kunci kombinasi + auto-batal 24 jam + konfirmasi diterima (B8), moderasi AI chat (B9), Google + OTP HP (B10), rating/ulasan/media (B11). Rute mengikuti bagian 9.0; diagram baru fitur target ada di bagian 21–26 di bawah.

## 21. Login via Google dan verifikasi nomor HP OTP (P19, target 2.3)

```mermaid
flowchart TD
    A(["Klik Masuk dengan Google<br/>di /masuk atau /daftar"]) --> B["Frontend menerima credential<br/>ID token Google"]
    B --> C["POST /auth/google"]
    C --> D{"Token valid?<br/>signature, audience, issuer,<br/>exp, email_verified"}
    D -->|Tidak| D1["401: gagal masuk<br/>coba lagi"] --> A
    D -->|Ya| E{"Email sudah terdaftar?"}
    E -->|Ya, role lain| E1["Login sebagai role itu<br/>arahkan ke areanya"]
    E -->|Ya, CUSTOMER| E2["Tautkan googleSubject<br/>tanpa akun duplikat"]
    E -->|Belum| E3["Buat akun CUSTOMER baru<br/>passwordHash + phone kosong<br/>phoneVerifiedAt kosong"]
    E2 --> F["Terbitkan JWT Ratis 8 jam"]
    E3 --> F
    F --> G{"Akun Google dan<br/>phoneVerifiedAt masih kosong?"}
    G -->|Tidak| H(["Ke next transaksi<br/>atau beranda / area pelanggan"])
    G -->|Ya| I["Arahkan /pelanggan/profil/no-hp<br/>?next=rute asal transaksi"]
    I --> J["Isi nomor HP Indonesia"]
    J --> K["POST /auth/me/phone/request-otp<br/>backend simpan hash kode<br/>kedaluwarsa 5 menit"]
    K --> L["Kirim kode 6 digit via WhatsApp OTP<br/>SMS sebagai fallback"]
    L --> M["Masukkan kode<br/>POST /auth/me/phone/verify-otp"]
    M --> N{"Kode benar dan<br/>belum kedaluwarsa?"}
    N -->|Tidak| N1["Error jelas + kurangi percobaan<br/>kode habis/kedaluwarsa: minta baru"] --> M
    N -->|Ya| O{"Nomor dipakai akun lain?"}
    O -->|Ya| O1["409: nomor sudah tertaut"] --> J
    O -->|Tidak| P["Simpan phone + phoneVerifiedAt<br/>tandai OTP terpakai"]
    P --> H
```

Catatan:

- Nama/email/`subject` tidak pernah dipercaya dari frontend; backend memverifikasi ID token Google terhadap `GOOGLE_CLIENT_ID` (PRD P19, bagian 11).
- Selama HP belum terverifikasi, pengguna Google tetap dapat melihat halaman publik dan keranjang lokal, tetapi endpoint checkout/chat/ulasan menjawab 403 `PHONE_VERIFICATION_REQUIRED` dan UI mengarahkan ke halaman ini dengan `next` yang sama. Akun lama berpassword yang sudah memiliki nomor HP dari registrasi tidak digerbang ulang.
- **Kondisi implementasi:** belum tersedia (B10/F12). Perlu `googleSubject`/`authProvider`/`phoneVerifiedAt`, tabel OTP, endpoint Google + OTP, dan kredensial provider OTP (WhatsApp/SMS) lewat environment.

## 22. Pembayaran manual "Tandai Dibayar", online Midtrans sandbox, dan kedaluwarsa 24 jam (P7, P16, target 2.3)

```mermaid
flowchart TD
    A(["Pesanan pending dibuat<br/>kombinasi fulfillment x pembayaran tervalidasi"]) --> B{"paymentMethod?"}
    B -->|Tunai<br/>hanya ambil| C1["Pelanggan bayar tunai<br/>di kasir saat pengambilan"]
    B -->|Transfer Bank manual<br/>di muka| C2["Pelanggan transfer ke rekening toko<br/>di luar sistem; tanpa unggah bukti"]
    B -->|Online| C3["Backend buat transaksi Snap sandbox<br/>order_id unik, gross_amount dari server<br/>paymentStatus = menunggu"]
    C3 --> C4["Pelanggan pilih QRIS atau VA bank<br/>di Snap Midtrans lalu membayar"]
    C4 --> C5{"Webhook masuk dan<br/>signature + nominal valid?"}
    C5 -->|settlement / capture accept| C6["paymentStatus = dibayar<br/>idempoten + notifikasi pelanggan"]
    C5 -->|pending / deny / cancel / expire| C7["Petakan paymentStatus<br/>sesuai bagian 26; pesanan tetap pending"]
    C5 -->|signature salah / nominal beda| C8["Tolak 401/400<br/>paymentStatus tidak berubah"]
    C7 --> C9{"Sudah 24 jam dan<br/>belum dibayar?"}
    C9 -->|Belum| C4
    C1 --> D{"Toko verifikasi penerimaan dana?"}
    C2 --> D
    D -->|Tunai diterima di kasir| D1["Pemilik/staf tekan<br/>Tandai Dibayar di panel toko"]
    D -->|Transfer masuk di mutasi| D1
    D -->|Belum| D2["paymentStatus tetap belum<br/>toko menindaklanjuti di luar sistem"]
    D1 --> E["paymentStatus = dibayar<br/>manual; status pesanan tidak berubah"]
    C6 --> E
    E --> F(["PaymentStatus hanya catatan<br/>alur status pesanan lanjut di bagian 14"])
    SCH["Scheduler backend berkala"] -.->|"Online + pending + umur >= 24 jam<br/>+ belum dibayar"| X["AUTO-BATAL SISTEM<br/>transaksi di-expire/cancel<br/>stok kembali tepat satu kali<br/>riwayat beraktor sistem + notifikasi"]
    X --> Y(["Pesanan dibatalkan final<br/>webhook bayar sesudahnya tidak menghidupkan pesanan"])
```

Catatan:

- Kunci kombinasi: `Tunai` hanya `ambil`; `antar` wajib di muka. Toko tidak memproses pesanan online sebelum lunas.
- Pembayaran manual **tanpa unggah bukti transfer** di Ratis; tombol "Tandai Dibayar" berada di panel toko (PRD Pemilik UMKM) dan hanya dapat dilakukan pemilik/staf. Pelanggan tidak memiliki endpoint untuk mengubah `paymentStatus`.
- Akun Midtrans adalah **sandbox bisnis individu tim** untuk uji pemasangan di role pelanggan (bukan per toko/production, tanpa settlement di PRD ini); opsi online disembunyikan bila kredensial sandbox belum dikonfigurasi.
- **Kondisi implementasi:** belum tersedia (B8/F10): tabel `payments`, pembuatan Snap, webhook, dan pekerjaan auto-batal 24 jam.

## 23. Konfirmasi "Pesanan diterima" untuk antar (P8, target 2.3)

```mermaid
flowchart TD
    A(["Detail pesanan antar<br/>status diproses"]) --> B{"Milik pelanggan?<br/>fulfillment = antar?<br/>status = diproses?"}
    B -->|Tidak| B1["409 / 403 / 404<br/>tombol tidak tampil"]
    B -->|Ya| C["Tombol Pesanan diterima tampil<br/>di banner detail pesanan"]
    C --> D["Klik + dialog konfirmasi<br/>barang sudah diterima?"]
    D --> E["POST /orders/me/:id/confirm-receipt"]
    E --> F{"Backend periksa ulang<br/>dalam transaksi?"}
    F -->|Tidak| F1["409 / 403 / 404<br/>muat ulang detail"] --> A
    F -->|Ya| G["Transaksi: diproses -> selesai<br/>completedAt + riwayat berpelaku pelanggan"]
    G --> H["Notifikasi selesai ke pelanggan dan toko"]
    H --> I{"Tujuan fulfillment?"}
    I -->|antar| J["Ulasan per item terbuka<br/>bagian 25"]
    I -.->|ambil: toko tandai selesai<br/>saat serah-terima| J
    J --> K(["Pesanan selesai final"])
```

Catatan:

- Konfirmasi hanya untuk pesanan `antar` milik sendiri yang berstatus `diproses`; klik setelah `selesai` ditolak 409 dan tidak menggandakan efek. Untuk `ambil`, pelanggan tidak menekan tombol ini — toko yang menandai selesai saat serah-terima di toko.
- **Kondisi implementasi:** endpoint konfirmasi diterima belum tersedia (B8); tombol UI di detail pesanan adalah target F10.

## 24. Chat pelanggan–pemilik dengan moderasi AI dan bubble gagal kirim (P17, target 2.3)

```mermaid
flowchart TD
    A(["Mulai chat dari halaman<br/>toko, produk, atau pesanan"]) --> B{"Sudah login CUSTOMER<br/>dan HP terverifikasi bila via Google?"}
    B -->|Tidak| B1["Arahkan /masuk?next=chat<br/>atau verifikasi HP"] --> B
    B -->|Ya| C["Percakapan dengan pemilik toko<br/>staf tidak membalas pada versi ini"]
    C --> D["Ketik pesan teks 1-1000 karakter<br/>hanya teks; tidak ada tombol lampiran"]
    D --> E["Kirim"]
    E --> F["Pemindaian moderasi AI real-time<br/>+ deteksi pola kontak pribadi<br/>dan daftar kata kasar sebagai pengaman"]
    F --> G{"Lolos moderasi?"}
    G -->|Ya| H["Simpan ChatMessage<br/>perbarui lastMessageAt + unread penerima<br/>notifikasi chat masuk untuk penerima"]
    H --> I(["Pesan tampil di kedua sisi"])
    G -->|Tidak: kontak pribadi /<br/>kata kasar / lampiran| J["400 CHAT_CONTACT_BLOCKED /<br/>CHAT_ABUSE_BLOCKED / CHAT_ATTACHMENT_NOT_ALLOWED<br/>tidak disimpan, tidak diteruskan, tidak menambah unread"]
    J --> K["Di layar pengirim saja: bubble lokal<br/>status gagal kirim + ikon tanda seru<br/>merah di sudut kanan bawah bubble"]
    K --> L["Kotak peringatan kuning sistem<br/>tepat di bawah bubble:<br/>dijelaskan diblokir otomatis demi keamanan<br/>dan perlindungan data pribadi"]
    L --> M["Pengirim perbaiki teks<br/>lalu kirim ulang sebagai pesan baru"]
    M --> D
```

Catatan:

- Bubble gagal bersifat **lokal di sesi pengirim** (tidak dimuat dari server saat percakapan dimuat ulang) supaya pesannya dapat dilihat dan diperbaiki; penerima tidak pernah melihat bubble maupun kotak kuning itu.
- Aturan yang sama berlaku dua arah: pemilik yang mengirim pelanggaran juga melihat bubble gagal + kotak kuning di layarnya, dan pesan tidak sampai ke pelanggan.
- **Kondisi implementasi:** UI chat dan endpoint chat dasar sudah ada; moderasi AI, tampilan bubble gagal, dan notifikasi chat masuk adalah target (B9/F11). Pencatatan pelanggaran ke `chat_moderation_logs` mengikuti PRD P17.

## 25. Ulasan produk, media Cloudinary, moderasi AI, dan laporkan (P18, target 2.3)

```mermaid
flowchart TD
    A(["Detail pesanan selesai<br/>antar: sesudah konfirmasi diterima"]) --> B{"Item milik pelanggan,<br/>pesanan selesai, belum ada<br/>ulasan aktif untuk item?"}
    B -->|Tidak| B1["Tombol Beri ulasan tidak tampil<br/>atau 403 / 404 / 409"]
    B -->|Ya| C["Form ulasan: bintang 1-5 wajib<br/>teks opsional <=1000 karakter"]
    C --> D{"Lampirkan media?"}
    D -->|Tidak| G["Kirim ulasan tanpa media"]
    D -->|Ya| E{"Cloudinary dikonfigurasi?"}
    E -->|Tidak| E1["Pemilih media mati<br/>kirim rating + teks saja"] --> G
    E -->|Ya| F["Minta signature backend<br/>POST /me/reviews/media/sign"]
    F --> F2["Unggah langsung ke Cloudinary<br/>gambar <=10 MB; video <=50 MB/60 detik<br/>maks 2 video, maks 6 berkas"]
    F2 --> F3{"Hasil unggah valid?<br/>hanya image/video?"}
    F3 -->|Tidak| F4["400 REVIEW_MEDIA_NOT_ALLOWED<br/>perbaiki/pilih ulang berkas"] --> D
    F3 -->|Ya| G
    G --> H["Backend validasi ulang syarat,<br/>kepemilikan, rating, teks, media"]
    H --> I["Pemindaian moderasi AI<br/>kontak pribadi / kata kasar"]
    I --> J{"Lolos moderasi?"}
    J -->|Tidak| J1["400 REVIEW_MODERATION_BLOCKED<br/>tidak tayang, tidak dihitung<br/>form tampilkan kotak kuning alasan"]
    J1 --> C
    J -->|Ya| K["Transaksi: simpan published + media<br/>hitung ulang ratingAvg/ratingCount<br/>notifikasi ulasan baru ke pemilik"]
    K --> L(["Ulasan tampil publik<br/>nama tersamar, media Cloudinary"])
    L --> M{"Aksi pada ulasan terbit"}
    M -->|Penulis: Hapus| N["Konfirmasi hapus -> hitung ulang rating<br/>destroy media di Cloudinary<br/>boleh tulis ulasan baru"]
    M -->|Penulis: Edit| N1["Tidak tersedia di mana pun"]
    M -->|Pengguna login lain: Laporkan| O["Catat review_reports<br/>admin periksa"]
    O --> P{"Admin sembunyikan?"}
    P -->|Ya| P1["status hidden: tidak tampil<br/>tidak dihitung + notifikasi penulis"]
    P -->|Tidak| P2["Ulasan tetap published"]
    M -->|Pemilik| Q["Hanya membaca<br/>balasan pemilik fase berikutnya"]
```

Catatan:

- Ulasan terbit **tidak dapat diedit**; penulis hanya dapat menghapus lalu menulis baru. Nama pengulas selalu tampil tersamar (mis. "Budi S.") termasuk kepada tamu.
- **Kondisi implementasi:** belum tersedia (B11/F13): tabel ulasan/media/laporan/log moderasi, moderasi AI, endpoint signature Cloudinary, dan UI form.

## 26. Status pembayaran (P16, PRD bagian 7.3)

```mermaid
stateDiagram-v2
    [*] --> belum: Pesanan manual dibuat di checkout
    [*] --> menunggu: Transaksi Snap Midtrans dibuat (Online)
    belum --> dibayar: Toko tekan Tandai Dibayar (panel toko)
    menunggu --> dibayar: Webhook settlement / capture accept
    menunggu --> gagal: Webhook deny / cancel
    menunggu --> expired: Webhook expire
    gagal --> menunggu: Transaksi Snap baru (pesanan belum final, < 24 jam)
    expired --> menunggu: Transaksi Snap baru (pesanan belum final, < 24 jam)
    dibayar --> refund: Webhook refund / partial_refund atau dashboard Midtrans
```

Catatan:

- Status pembayaran **terpisah** dari status pesanan: semua transisi di atas hanya mengubah `paymentStatus` (dan notifikasi), tidak memicu `pending`/`diproses`/`selesai`.
- Bila pesanan dibatalkan (oleh pelanggan, toko, atau auto-batal 24 jam), transaksi Midtrans yang belum dibayar di-expire/cancel; pembayaran online sesudah auto-batal tidak menghidupkan kembali pesanan (bagian 22).
- `Tandai Dibayar` manual hanya oleh pemilik/staf di panel toko setelah tunai diterima di kasir atau transfer terverifikasi di mutasi rekening toko; tidak ada unggah bukti oleh pelanggan.
