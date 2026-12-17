# Persiapan Desain UI Role Pelanggan Ratis (v2.3)

Dokumen ini adalah panduan desain UI untuk role pelanggan Ratis, disusun dari `PRD_Ratis_Role_Pelanggan_v2.md` **v2.3** dan `Flowchart dan Alur Role Pelanggan.md` **v2.3**. Isinya mencakup fitur tiap halaman, alur pelanggan, **satu tema tunggal**, **satu set komponen**, dan prompt siap pakai untuk Google Stitch. Dokumen ini diperbarui untuk pekerjaan **bikin ulang semua tampilan UI role pelanggan**: spesifikasi halaman, komponen baru (Google/OTP, rating & ulasan, chat AI, pembayaran online), dan prompt per halaman di bagian 6 mengikuti keputusan v2.3.

Cara pakai:

1. Buka Google Stitch, lalu tempel **Global style prompt** (bagian 6.1).
2. Tempel prompt halaman yang ingin dibuat (bagian 6.2).
3. Iterasi desain dengan instruksi tambahan, misalnya "lebih ringkas", "kartu produk lebih padat", atau "buat versi desktop".
4. Catatan: Stitch menerima **prompt teks**, bukan kode Mermaid. Diagram Mermaid di dokumen ini dipakai untuk dokumentasi alur, bukan untuk ditempel ke Stitch.

## 1. Ringkasan

Area pelanggan Ratis dipakai untuk:

- Menelusuri toko UMKM `aktif` dan produk, mencari, melihat kategori, rating, dan ulasan tanpa login; tamu boleh menyimpan produk di keranjang lokal, login wajib saat checkout/chat/ulasan.
- Mendaftar dan masuk sebagai pelanggan (email/password atau **Google**, lalu verifikasi HP OTP untuk akun Google).
- Membaca halaman toko dan detail produk termasuk rating agregat dan ulasan publik.
- Mengisi keranjang lokal per toko.
- Membuat pesanan per toko (checkout) dengan tujuan, catatan, dan metode pembayaran terkunci: tunai hanya `ambil`, `antar` wajib di muka (transfer manual atau online Midtrans sandbox QRIS/VA, batas 24 jam).
- Melihat konfirmasi pesanan, riwayat pesanan, detail pesanan, status pembayaran, dan riwayat status; mengonfirmasi **"Pesanan diterima"** khusus `antar`.
- Membatalkan pesanan sendiri selagi `pending`.
- Chat teks dengan pemilik toko dengan moderasi AI (bubble gagal kirim + kotak kuning).
- Memberi rating/ulasan produk (dengan media gambar/video) setelah pesanan `selesai`; melaporkan ulasan.
- Menerima notifikasi dalam aplikasi tentang pesanan, pembayaran, dan chat masuk.
- Mengelola profil pelanggan, verifikasi nomor HP, ganti kata sandi, alamat tersimpan (Could).

Pelanggan **tidak** mengelola toko, produk, stok, keuangan, kategori, staf, atau status toko, tidak menandai pembayaran lunas sendiri, dan tidak mengedit ulasan yang sudah terbit. Target utama: pelanggan dapat mencari produk dan membuat pesanan pertama dalam waktu singkat, memantau status pesanan dengan jelas, dan semua halaman nyaman di ponsel 390 px.

### 1.1 Satu tema, satu komponen

Seluruh halaman pelanggan memakai **satu tema tunggal "Ratis Customer Light"** dan **satu set komponen yang sama**. Tidak ada tema per halaman, tidak ada warna khusus per halaman, dan tidak ada dark mode versi pertama. Identitas visual Ratis **sama** dengan panel admin, pemilik, dan staf (teal `#0F766E`, font Plus Jakarta Sans, radius, spacing, badge, dialog sama); yang berbeda hanya struktur navigasi dan konten area pelanggan, bukan tema warna komponen.

- **Satu palet warna** (bagian 3.1); semua warna komponen merujuk token di sana.
- **Satu set komponen** (bagian 3.4); tidak membuat varian komponen berbeda per halaman.
- **Satu pola state** loading/kosong/error/403/404/sesi-berakhir (bagian 5.14).
- **Satu pola dialog konfirmasi** dan toast.

### 1.2 Catatan aturan desain (rulebook)

- **UI dibuat sendiri tanpa template**; tidak memakai kit desain atau template e-commerce siap pakai.
- **Tidak memuat banner iklan atau materi promosi**; tidak ada konten promo/voucher; teks bersifat informatif.
- Tidak ada emoji di UI; ikon memakai Lucide.

### 1.3 Perbedaan dengan panel lain

| Aspek | Pelanggan | Staf/kasir | Pemilik UMKM | Admin |
| --- | --- | --- | --- | --- |
| Peran | Belanja dan pantau pesanan sendiri | Operasional toko | Menjalankan usaha | Mengawasi platform |
| Perangkat utama | Ponsel | Ponsel/tablet | Ponsel | Desktop |
| Navigasi | Header atas + (opsional) bottom nav; **tanpa sidebar panel toko** | Bottom nav + drawer | Bottom nav + drawer | Sidebar penuh |
| Cakupan data | Hanya data sendiri + toko `aktif` | Tokonya | Tokonya | Lintas toko (baca) |
| Pesanan | Membuat; membatalkan sendiri selagi `pending` | Memproses; membatalkan toko | Memproses; membatalkan toko | Hanya baca |
| Keuangan | Tidak terlihat | Tidak terlihat | Pemasukan + pengeluaran | Tidak mengakses |
| Pembayaran | Manual di luar sistem (tunai khusus `ambil`/transfer di muka, tanpa unggah bukti) atau online via Midtrans sandbox; tidak menandai lunas sendiri | Catat `paymentStatus`; tekan **"Tandai Dibayar"** manual | Sama (panel toko) | Tidak berhubungan |
| Warna brand | Teal Ratis | Teal Ratis | Teal Ratis | Teal Ratis |

### 1.4 Halaman yang didesain

1. Beranda / storefront (`/`).
2. Login (`/masuk`, halaman bersama; tampilan pelanggan).
3. Registrasi pelanggan (`/daftar`).
4. Halaman toko (`/toko/:slug`).
5. Detail produk (`/toko/:slug/produk/:id`).
6. Keranjang (`/keranjang`).
7. Checkout (`/pelanggan/checkout/:shopSlug`).
8. Konfirmasi pesanan (`/pelanggan/pesanan/:id/konfirmasi`).
9. Pesanan saya (`/pelanggan/pesanan`).
10. Detail pesanan (`/pelanggan/pesanan/:id`).
11. Notifikasi (`/pelanggan/notifikasi`).
12. Profil saya (`/pelanggan/profil`).
13. Ganti kata sandi (`/pelanggan/profil/password`, Could).
14. Chat pelanggan–pemilik (`/pelanggan/chat`, moderasi AI; layar baru v2.3).
15. Status pembayaran online (`/pelanggan/pesanan/:id/pembayaran`; layar baru v2.3).
16. Form ulasan produk (`/pelanggan/pesanan/:id/items/:itemId/ulasan`; layar baru v2.3).
17. Verifikasi nomor HP OTP (`/pelanggan/profil/no-hp`; layar baru v2.3).
18. State bersama, dialog, dan halaman error.
19. (Could) Pencarian produk lintas toko, alamat tersimpan, pesan ulang.

Panel admin, pemilik, dan staf tidak termasuk dalam dokumen ini.

### 1.5 Target pengalaman

| Pengalaman | Target |
| --- | --- |
| Mencari toko atau produk | Kurang dari 30 detik |
| Registrasi sampai pesanan pertama | Kurang dari 3 menit |
| Membuat pesanan dari keranjang | Minimal langkah konfirmasi |
| Memahami status pesanan | Kurang dari 10 detik di halaman detail |
| Membatalkan pesanan `pending` | Konfirmasi + alasan opsional |
| Ukuran layar utama | 390 px ponsel, tetap nyaman di 1440 px desktop |
| Ukuran target sentuh | Minimal 44 x 44 px |
| Waktu muat halaman toko / pesanan | Kurang dari 3 detik saat backend aktif |

## 2. Prinsip desain

- **Mobile-first, desktop-comfortable:** semua aksi Must dirancang untuk satu tangan di ponsel, lalu diperlebar untuk desktop.
- **Satu tema, satu komponen:** identitas dan warna komponen konsisten di semua halaman; hanya layout yang beradaptasi.
- **Satu langkah berikutnya jelas:** setiap halaman menunjukkan aksi utama, misalnya "Tambah ke keranjang", "Checkout", "Buat pesanan", atau "Batalkan".
- **Kepercayaan & transparansi:** harga, stok, total dihitung server; pilihan bayar selalu dijelaskan per kombinasinya — tunai di kasir khusus `ambil`, transfer manual di muka di luar sistem (tanpa unggah bukti), atau online via Midtrans sandbox QRIS/VA dengan peringatan **batas 24 jam**. Status pembayaran dan status pesanan ditampilkan sebagai dua hal terpisah.
- **Rating membantu keputusan:** bintang rata-rata satu desimal, jumlah ulasan, distribusi, dan ulasan bernama tersamar tampil publik agar pembeli lain terbantu; ulasan terlarang ditahan moderasi AI dengan peringatan kuning, bukan diam-diam hilang.
- **Stok jujur:** badge "Stok menipis"/"Stok habis", peringatan stok berubah, dan tombol nonaktif bila tidak bisa dipesan.
- **Aman untuk aksi berisiko:** batalkan pesanan, hapus dari keranjang, kosongkan toko, hapus alamat, ganti kata sandi selalu memakai dialog konfirmasi; aksi destruktif memakai warna danger.
- **Beban kognitif rendah:** bahasa Indonesia sederhana; sembunyikan detail sekunder; grup keranjang per toko; ringkasan sebelum kirim.
- **Ramah data kosong:** loading (skeleton), empty, error, 403/404, sesi-berakhir selalu punya tampilan jelas.
- **Aksesibilitas:** kontras cukup, focus ring, label form, error dekat kolom, target sentuh, keyboard, `aria-label`, tidak mengandalkan warna saja.
- **Tanpa promo & template:** tidak ada banner iklan/promo; UI dibuat sendiri.

## 3. Design system (satu tema)

### 3.1 Palet warna (satu set token)

| Token | Hex | Pemakaian |
| --- | --- | --- |
| Primary | `#0F766E` | Tombol utama, menu aktif, tautan, aksen |
| Primary hover | `#115E59` | Hover tombol utama |
| Primary soft | `#CCFBF1` | Latar ikon, highlight ringan, menu aktif |
| Ink | `#0F172A` | Judul dan teks utama |
| Muted | `#64748B` | Teks sekunder, metadata |
| Background | `#F8FAFC` | Latar halaman |
| Surface | `#FFFFFF` | Kartu, panel, modal, bottom sheet |
| Border | `#E2E8F0` | Garis kartu, tabel, input, pembagi |
| Pending | `#F59E0B` / `#FEF3C7` | Badge pesanan `pending` |
| Diproses | `#2563EB` / `#DBEAFE` | Badge pesanan `diproses`, info biru |
| Selesai | `#22C55E` / `#DCFCE7` | Badge pesanan `selesai`, toko `aktif`, sukses |
| Dibatalkan | `#EF4444` / `#FEE2E2` | Badge pesanan `dibatalkan`, danger, error |
| Nonaktif | `#64748B` / `#E2E8F0` | Badge akun/toko `nonaktif` |
| Stok menipis | `#D97706` / `#FFFBEB` | Badge stok menipis |
| Stok habis | `#DC2626` / `#FEE2E2` | Badge stok habis |
| Info | `#2563EB` | Pesan informasi, `paymentStatus` `menunggu` |
| Warning (kotak kuning) | `#92400E` teks / `#FFFBEB` latar / `#F59E0B` border | Kotak peringatan sistem: bubble chat gagal kirim dan ulasan ditahan moderasi AI |
| Bayar: belum | `#92400E` / `#FEF3C7` | Badge `paymentStatus` `belum` (manual) |
| Bayar: menunggu | `#1D4ED8` / `#DBEAFE` | Badge `paymentStatus` `menunggu` (online) |
| Bayar: dibayar | `#15803D` / `#DCFCE7` | Badge `paymentStatus` `dibayar` dan `refund` selesai |
| Bayar: gagal/expired | `#B91C1C` / `#FEE2E2` | Badge `paymentStatus` `gagal` / `expired` |
| Bayar: refund | `#7C3AED` / `#EDE9FE` | Badge `paymentStatus` `refund` |
| Rating bintang | `#F59E0B` (fill) | Ikon bintang rating/ulasan (selalu disertai angka/label, bukan warna saja) |
| Danger | `#DC2626` | Tombol batalkan/hapus, aksi berisiko |
| Success text | `#16A34A` | Toast sukses, total berhasil |

Satu palet untuk semua halaman. Warna status **tidak boleh** menjadi satu-satunya pembeda; selalu sertakan label teks atau ikon. Tidak ada warna khusus keuangan karena pelanggan tidak melihat data keuangan toko. Tidak ada dark mode. Palet adalah usulan dan boleh disesuaikan dengan brand Ratis, tetapi konsisten lintas halaman.

### 3.2 Tipografi

- **Font:** Plus Jakarta Sans (Google Fonts).
- **Judul halaman:** 24px / 32px, weight 700.
- **Judul kartu / harga produk:** 18px / 26px, weight 600.
- **Body:** 14px / 22px, weight 400; di ponsel 15px / 24px.
- **Label:** 12px / 16px, weight 600.
- **Nominal Rupiah & total:** weight 700; total pesanan lebih besar; angka rata kanan di ringkasan.
- **Teks kecil:** 12px / 18px, weight 400.
- **Tombol:** 14px / 20px, weight 600.
- **Input di ponsel:** 16px untuk mencegah zoom otomatis browser.

### 3.3 Spacing, radius, shadow

- Skala spacing: 4, 8, 12, 16, 24, 32, 40, 48px.
- Radius input dan tombol: 12px; radius kartu: 16px; radius modal & bottom sheet: 20px; radius badge/chip: 999px.
- Shadow kartu: `0 1px 2px rgba(15, 23, 42, 0.06)`; shadow modal: `0 16px 40px rgba(15, 23, 42, 0.16)`.
- Padding konten: 20px ponsel, 32px desktop; lebar konten maksimal 1280px.
- Tinggi header atas: 72px desktop, 56px ponsel; tinggi bottom navigation (bila dipakai): 64px + safe area.
- Target sentuh minimal 44 x 44px.

### 3.4 Komponen (satu set, dipakai semua halaman)

**Tombol:** `Button` primary, secondary, ghost, danger, text; `IconButton`; `LinkButton`; `QtyStepper` (+/- bilangan bulat 1..min(99, stok)); `LoadingButton` (spinner + nonaktif); `StickyActionBar`; `ChipFilter`; `SegmentedControl`; `TabBar`.

**Input:** `TextInput`, `SearchInput`, `PasswordInput` (show/hide), `Textarea`, `Select`, `RadioGroup`, `Checkbox`, `QtyInput`, `DateRange`, `CharCounter`, `FieldError`, label selalu terlihat; `AmountField` Rupiah integer.

**Kartu:** `ShopCard`, `ProductCard` (dengan rating agregat), `OrderCard`, `OrderSummary`, `CartItemCard`, `CartGroup`, `NotificationCard`, `ProfileCard`, `InfoCard`, `KpiCard`, `PaymentNoteCard`, `AddressCard`, `StickySummaryCard`, `RatingSummaryCard`, `ReviewCard`, `PaymentMethodCard` (radio Tunai/Transfer/Online QRIS-VA), `PaymentStatusCard`, `PhoneVerifyCard`.

**Badge & status:** `OrderStatusBadge` (`pending`/`diproses`/`selesai`/`dibatalkan`), `StockBadge` (`Stok menipis`/`Stok habis`), `ShopStatusBadge`, `RoleBadge`, `PaymentStatusBadge` (`belum`/`menunggu`/`dibayar`/`gagal`/`expired`/`refund`), `PaymentMethodChip`, `FulfillmentBadge` (`ambil`/`antar`), `RatingBadge` (bintang + angka satu desimal + jumlah ulasan).

**Navigasi:** `AppHeader` (logo Ratis, pencarian, keranjang + badge, lonceng + badge, profil/logout atau Masuk/Daftar), `MobileNav`, `Breadcrumb`, `Pagination`, `BackButton`, `Footer`.

**Overlay & umpan balik:** `Toast` (sukses/gagal/info), `Dialog`/`BottomSheet`, `ConfirmDialog` (aksi berisiko), `CancelOrderSheet`, `Skeleton`, `EmptyState`, `ErrorState`, `NotFoundPage`, `ForbiddenPage`, `SessionExpired`, `NotificationBell`, `Banner`/`Alert`, `Tooltip`.

**Khusus pelanggan:** `PaymentNoteCard` (instruksi sesuai metode: tunai di kasir / transfer di muka / online; bukan satu teks untuk semua metode), `PaymentMethodRadioGroup` (kunci kombinasi: Tunai hanya `ambil`, `antar` wajib di muka, QRIS/VA untuk Online), `PaymentCountdownBanner` (sisa batas 24 jam online), `OrderCodeCopy`, `OrderStatusStepper` (pending → diproses → selesai / dibatalkan), `OrderTimeline`, `CartBadge`, `PaymentStatusNote`, `ShopContactCard`, `ConfirmReceiptButton` (dialog "Pesanan diterima", khusus `antar` `diproses`), `GoogleButton` ("Masuk dengan Google"), `OtpInput` (6 kotak kode), `PhoneGateBanner`, `StarRatingInput`, `RatingDistributionBar`, `ReviewMediaGallery` (preview gambar/video), `MediaUploader` (progress unggah Cloudinary), `ReportReviewButton` + `ReportDialog`, `ConversationListItem`, `ChatBubble` (termasuk varian **gagal kirim**: ikon seru merah sudut kanan bawah), `SystemWarningBox` (kotak kuning di bawah bubble gagal / peringatan moderasi ulasan).

### 3.5 Ikon dan ilustrasi

- Ikon: **Lucide outline**, 16/20/24px; tombol ikon punya `aria-label`; tidak ada emoji.
- Status pesanan: jam `pending`, roda gigi `diproses`, centang `selesai`, silang `dibatalkan`.
- Stok: kotak `stok`, segitiga peringatan `stok menipis`, silang `stok habis`.
- Lain: keranjang, lonceng, pencarian, profil, lokasi (antar), toko (ambil), uang tunai (tunai di kasir), transfer (bank), QRIS (ikon QR), kartu (VA bank), jam/waktu (batas 24 jam), bintang rating, gambar/video + unggah (media ulasan), bendera (laporkan), chat (pesan teks), perisai telepon (verifikasi HP), panah kembali. Ikon seru merah pada bubble gagal memakai ikon alert lingkaran Lucide berwarna danger di sudut kartu bubble.
- Ilustrasi empty state garis sederhana; foto produk & toko rasio 1:1 / 16:9 dengan placeholder.

### 3.6 Layout global

**Semua ukuran:**

- **Header atas** logo Ratis + nama; pencarian (Could lintas toko); **keranjang** badge; **notifikasi** badge (saat login); profil + logout (login) atau **Masuk** + **Daftar** (belum login). **Tanpa sidebar panel toko.**
- Halaman publik (`/`, `/toko/...`, `/keranjang`, `/masuk`, `/daftar`) **tidak** di bawah `/pelanggan` dan bisa dibuka tanpa token.
- Area `/pelanggan/...` proteksi rute role `CUSTOMER`; tanpa token → `/masuk?next=...`.
- State loading/empty/error di semua halaman; cold start "Menyiapkan data, mohon tunggu".

**Desktop (1440px):** header 72px; konten maksimal 1280px; grid kartu toko/produk multi-kolom; daftar pesanan tabel + detail; ringkasan checkout 2 kolom.

**Ponsel (390px):** top app bar 56px; kartu penuh; filter chip horizontal; tabel → kartu; **sticky action bar** checkout & detail; aksi satu tangan; padding bawah agar tidak tertutup nav; safe area. **Opsional bottom navigation** (Beranda, Pesanan, Notifikasi, Profil + keranjang) bila diinginkan; jika dipakai, konsisten di semua halaman pelanggan dan tidak bersamaan dengan sidebar.

### 3.7 Aksesibilitas dan responsif

- Kontras teks minimal 4.5:1; focus ring terlihat; label input terlihat; error dekat kolom + diumumkan screen reader.
- Tidak mengandalkan warna saja; label + ikon.
- Target sentuh minimal 44x44px; dialog menangkap fokus, tutup Escape (desktop); `aria-label`.
- Tidak ada scroll horizontal ponsel kecuali tabel/kartu yang memang digeser; safe area notch.

## 4. Peta halaman dan alur

### 4.1 Peta rute (sesuai PRD bagian 9.0)

```mermaid
flowchart TD
    PUB(["Publik tanpa login"]) --> H["Beranda /"]
    PUB --> L["Login /masuk"]
    PUB --> R["Daftar /daftar"]
    H --> T["Toko /toko/:slug"]
    T --> P["Produk /toko/:slug/produk/:id"]
    P --> K["Keranjang /keranjang"]
    T --> K
    K --> C["Checkout /pelanggan/checkout/:shopSlug"]
    C --> CF["Konfirmasi /pelanggan/pesanan/:id/konfirmasi"]
    AREA(["Area pelanggan CUSTOMER"]) --> O["Pesanan /pelanggan/pesanan"]
    AREA --> OD["Detail /pelanggan/pesanan/:id"]
    AREA --> N["Notifikasi /pelanggan/notifikasi"]
    AREA --> PR["Profil /pelanggan/profil"]
    AREA --> CH["Chat /pelanggan/chat"]
    PR --> PW["Password /pelanggan/profil/password"]
    PR --> HP["Verifikasi HP /pelanggan/profil/no-hp"]
    OD --> PAY["Pembayaran online /pelanggan/pesanan/:id/pembayaran"]
    OD --> FORM["Form ulasan /pelanggan/pesanan/:id/items/:itemId/ulasan"]
    CF --> OD
    CF --> PAY
```

### 4.2 Alur menelusuri dan checkout (satu tema, satu komponen)

```mermaid
flowchart TD
    A(["Buka / (tanpa login)"]) --> B["Cari toko q + halaman<br/>hanya toko aktif"]
    B --> C["Buka toko /toko/:slug"]
    C --> D["Cari/filter produk di toko"]
    D --> E["Detail produk + pilih jumlah"]
    E --> F["Tambah ke keranjang"]
    F --> G["Keranjang /keranjang<br/>grup per toko"]
    G --> H{"Login CUSTOMER aktif?<br/>Akun Google: HP terverifikasi?"}
    H -->|Tidak| I["/masuk?next=... atau /daftar<br/>atau verifikasi HP OTP"] --> H
    H -->|Ya| J["Checkout per toko"]
    J --> K["Tujuan ambil/antar + alamat + catatan<br/>metode bayar terkunci: Tunai hanya ambil<br/>antar wajib di muka; Online QRIS/VA"]
    K --> L["Konfirmasi + Buat pesanan"]
    L --> M{"Stok & toko valid, kombinasi sah,<br/>& total server ok?"}
    M -->|Tidak| M1["Error + perbarui keranjang"] --> G
    M -->|Ya| N["Pesanan pending RTS-...<br/>stok berkurang sekali<br/>konfirmasi ke pelanggan + notifikasi toko"]
    N --> O(["Konfirmasi pesanan<br/>instruksi sesuai metode"])
    O --> P{"Metode?"}
    P -->|Manual| P1["Tunai di kasir (ambil) / transfer di muka<br/>toko Tandai Dibayar; tanpa unggah bukti"]
    P -->|Online| P2["Bayar via Snap Midtrans sandbox<br/>belum dibayar >24 jam = auto-batal"]
    P1 --> Q["Lacak status, konfirmasi diterima (antar),<br/>lalu beri ulasan di Pesanan / Detail"]
    P2 --> Q
```

### 4.3 Alur status pesanan (warna satu tema)

```mermaid
stateDiagram-v2
    [*] --> pending: Pelanggan checkout
    pending --> diproses: Toko memproses
    pending --> dibatalkan: Pelanggan membatalkan pesanannya sendiri
    pending --> dibatalkan: Toko membatalkan + alasan
    pending --> dibatalkan: Sistem auto-batal online > 24 jam belum dibayar
    diproses --> selesai: Toko menyelesaikan (ambil serah-terima)
    diproses --> selesai: Pelanggan konfirmasi Pesanan diterima (antar)
    diproses --> dibatalkan: Toko membatalkan + alasan
    selesai --> [*]
    dibatalkan --> [*]
```

- Badge konsisten: `pending` amber, `diproses` biru, `selesai` hijau, `dibatalkan` merah. Badge `paymentStatus` terpisah (`belum`/`menunggu`/`dibayar`/`gagal`/`expired`/`refund`) selalu tampil berdampingan, bukan pengganti status pesanan.
- **Pelanggan memicu `pending -> dibatalkan`** untuk pesanannya sendiri selagi `pending` **dan `diproses -> selesai` khusus `antar` lewat tombol "Pesanan diterima"**; tombol Batalkan hanya muncul pada `pending`, tombol Pesanan diterima hanya pada `antar` `diproses`.
- `selesai`/`dibatalkan` final; tidak ada pengembalian dana otomatis sistem (refund online manual lewat dashboard Midtrans).

## 5. Spesifikasi halaman

### 5.1 Beranda / storefront (`/`, publik)

**Tujuan:** pintu masuk menemukan toko UMKM `aktif`, tanpa login.

**Layout:** header + judul singkat; kolom pencarian `q` (jeda ~400ms, tercermin `?q=&page=`); grid `ShopCard`; pagination; (Could) tab "Toko | Produk"; footer. Tanpa banner iklan/promo.

**Fitur:**

1. Pencarian toko nama/deskripsi tidak peka huruf; pengurutan terbaru; pagination 10; jumlah hasil; Reset.
2. `ShopCard`: foto placeholder, nama, deskripsi dipotong, jumlah produk, "Lihat toko".
3. Hanya toko `aktif`; `pending`/`ditolak`/`nonaktif` tidak tampil.
4. Kategori aktif (`GET /public/categories`); filter kategori pada daftar toko memakai query `category` di `GET /public/shops` (toko aktif dengan produk aktif pada kategori itu).
5. Tautan **Masuk**/**Daftar** (belum login); keranjang di header.
6. Empty "Belum ada toko yang cocok"/"Belum ada toko aktif"; loading skeleton; error + Coba lagi; cold start.

### 5.2 Login (`/masuk`, halaman bersama; tampilan pelanggan)

**Tujuan:** pintu masuk aman; **satu halaman login bersama untuk semua role**.

**Layout:** kartu tengah; ponsel kartu penuh; desktop split opsional; logo Ratis; **tanpa sidebar**.

**Fitur:**

1. Email + password; validasi; `PasswordInput` show/hide; tombol **Masuk** loading + nonaktif; Enter; fokus email.
2. Error umum "Email atau password salah"; "Akun dinonaktifkan"; "Terlalu banyak percobaan" (429); sesi berakhir.
3. **Redirect sesuai role:** pelanggan ke `next` atau `/`; owner/staf/admin ke area rolenya. Pengguna login membuka `/masuk` dialihkan.
4. `/masuk?next=<rute asal>`; setelah login kembali `next`.
5. Tautan **Daftar** (`/daftar`); keranjang lokal tidak dihapus.
6. Identitas Ratis.
7. **"Masuk dengan Google"** (`GoogleButton` di bawah pemisah "atau"): alur Sign-In Google lalu `POST /auth/google`; berhasil → redirect sesuai role/`next`; akun Google tanpa HP terverifikasi → halaman verifikasi HP (5.19) sebelum `next` transaksi. Tombol tidak tampil bila Google belum dikonfigurasi.

**Kondisi implementasi:** backend `POST /auth/login` sudah mengizinkan `CUSTOMER` (B1); tombol Google + halaman verifikasi HP adalah target (B10). Tampilan alur Google dirinci di 5.2 catatan ini dan spesifikasi 5.19.

### 5.3 Registrasi pelanggan (`/daftar`, publik)

**Tujuan:** membuat akun pelanggan tanpa bantuan; tidak membuat toko; tanpa verifikasi admin.

**Fitur:**

1. Lima kolom label: **nama** (2–100), **email**, **nomor HP** (8–20, boleh `+62`), **password** (8–72), **konfirmasi password**; validasi langsung per kolom.
2. Penunjuk syarat password; show/hide kedua kolom password; tombol **Daftar** loading + nonaktif.
3. Email huruf kecil; 409 email dipakai di bawah kolom email; 400 per kolom; gangguan jaringan + Coba lagi; isi form tidak hilang.
4. Tautan "Sudah punya akun? Masuk"; catatan akun pelanggan tidak membuat toko.
5. Sukses: masuk otomatis + toast + `next` atau `/`.
6. Pengguna login membuka `/daftar` dialihkan.
7. Alternatif tanpa form: tombol **"Masuk dengan Google"** yang sama seperti di `/masuk` (akun baru langsung menjadi pelanggan, lalu diarahkan verifikasi HP bila belum terverifikasi).

**Kondisi implementasi:** `POST /auth/register-customer` sudah tersedia (B1); tombol Google adalah target (B10).

### 5.4 Halaman toko (`/toko/:slug`, publik)

**Tujuan:** lihat profil toko + katalog produknya.

**Layout:** header toko; toolbar; grid kartu produk; (desktop kolom 2/3 + ringkasan toko 1/3 opsional).

**Fitur:**

1. Header toko: foto, nama, deskripsi, alamat, **nomor HP publik toko**, badge `aktif`. **Kontak pribadi pemilik tidak tampil.**
2. Pencarian nama produk (sisi klien), filter kategori chip, pengurutan nama/harga.
3. `ProductCard`: foto, nama, kategori, harga Rupiah, stok + satuan, **rating agregat** (ikon bintang + angka satu desimal + jumlah ulasan, atau "Belum ada penilaian"), badge `Stok menipis`/`Stok habis`.
4. **Tambah ke keranjang** + toast + badge keranjang bertambah (tamu boleh, ke keranjang lokal); nonaktif bila stok habis/toko tidak aktif; link detail produk; kembali ke storefront.
5. **Tombol chat ke pemilik** di header toko; sebagai tamu klik mengarahkan ke `/masuk?next=/pelanggan/chat` (detail di 5.16).
6. Produk nonaktif tidak tampil; stok 0 tetap tampil tapi tidak bisa ditambah.
7. 404 ramah toko tidak ada/tidak `aktif`; katalog kosong; pencarian tanpa hasil + Reset; loading/error.

**Kondisi implementasi:** `GET /public/shops/:slug`; produk aktif; filter sisi klien; halaman ini `GET /public/shops/:slug` untuk memuat ulang.

### 5.5 Detail produk (`/toko/:slug/produk/:id`, publik)

**Tujuan:** memutuskan membeli.

**Fitur:**

1. Foto, nama, kategori, harga, stok, satuan, `minStock` bila ada, deskripsi; breadcrumb (Beranda, Toko, Produk); nama toko + link; badge stok.
2. `QtyStepper` 1..min(99, stok); tidak melebihi stok.
3. **Tambah ke keranjang** (tamu boleh, ke keranjang lokal); **Pesan sekarang** (isi keranjang lokal lalu menuju checkout; belum login → `/masuk?next=/pelanggan/checkout/:shopSlug`); kembali ke toko.
4. Catatan pembayaran ringkas yang **tidak mengklaim satu metode untuk semua**: "Metode bayar dipilih saat checkout — tunai hanya untuk ambil, transfer di muka untuk antar, atau online QRIS/VA" (opsional, informatif).
5. **Tombol chat ke pemilik** (tamu diarahkan login dengan `next` ke chat, 5.16).
6. **Bagian rating & ulasan (publik):** `RatingSummaryCard` (rata-rata bintang satu desimal, jumlah ulasan, batang distribusi 5–1) + daftar `ReviewCard` (nama pengulas **tersamar** "Budi S.", bintang, teks, galeri media gambar/video, waktu WIB) terurut terbaru dengan pagination dari `GET /public/products/:id/reviews`; tombol **"Laporkan"** hanya untuk pengguna login pada ulasan terbit; tombol **"Tulis ulasan"** — tamu → login, belum memenuhi syarat → penjelasan, memenuhi syarat → form (5.18). Tanpa ulasan tampilkan "Belum ada penilaian" + empty state ulasan.
7. Data produk dari `GET /public/shops/:slug` lalu pilih `id`; halaman bisa dimuat ulang; 404 ramah; stok habis nonaktif; loading/error.

### 5.6 Keranjang (`/keranjang`, publik; checkout butuh login)

**Tujuan:** tinjau belanjaan sebelum checkout.

**Fitur:**

1. **Grup per toko** (`CartGroup`); item foto, nama, harga, stok, `QtyStepper`, subtotal, hapus (konfirmasi); **kosongkan toko ini**.
2. Peringatan stok berubah / harga berubah / produk tidak dijual; item bermasalah ditandai & tidak bisa dipesan; saat dibuka muat ulang `GET /public/shops/:slug` per toko.
3. Total per toko (Σ jumlah x harga; **dihitung ulang server**); **Checkout per toko**; keranjang kosong → ajakan belanja + ke storefront; badge header sinkron.
4. Checkout tanpa login → `/masuk?next=/pelanggan/checkout/:shopSlug` (keranjang lokal utuh); akun Google tanpa HP terverifikasi → halaman verifikasi HP dengan `next` ke checkout.
5. Penyimpanan lokal kunci `ratis_cart_v1`, per `shopSlug` + `shopName` + items; bertahan reload; tidak tersinkron; grup toko dikosongkan setelah checkout toko sukses; **tidak dihapus saat login/logout**.
6. **Satu pesanan satu toko.**

### 5.7 Checkout (`/pelanggan/checkout/:shopSlug`, role `CUSTOMER`)

**Tujuan:** membuat pesanan satu toko.

**Layout:** ringkasan kiri + form; desktop 2 kolom; ponsel satu kolom + sticky bar; **sticky total**.

**Fitur:**

1. Ringkasan item + total; harga & stok **divalidasi ulang** sebelum ditampilkan; peringatan perubahan.
2. **Tujuan** `ambil`/`antar` (radio); **alamat** muncul + wajib 10–300 bila `antar`; (Could) pilih alamat tersimpan.
3. **Catatan opsional** (usulan maks 300) + `CharCounter`.
4. **Metode pembayaran terkunci kombinasi** (`PaymentMethodRadioGroup`):
   - **"Bayar langsung di toko (Tunai)"** — hanya tampil/aktif bila tujuan `ambil`; kotak info "Bayar tunai di kasir saat pengambilan".
   - **"Transfer manual di muka"** (`Transfer Bank`) — untuk `ambil` maupun `antar`; keterangan membayar ke rekening toko di luar sistem, ditandai lunas oleh toko lewat "Tandai Dibayar", **tanpa unggah bukti** di Ratis.
   - **"Bayar online via Midtrans"** (`Online`, hanya bila sandbox dikonfigurasi) — sub-pilihan di Snap: **QRIS** atau **Virtual Account bank**; peringatan **batas 24 jam** (belum dibayar → pesanan otomatis dibatalkan, stok kembali).
   Bila tujuan `antar`, pilihan Tunai disembunyikan/dinonaktifkan dengan penjelasan "bayar di muka wajib (COD belum tersedia)" dan pilihan tujuan yang berubah menyesuaikan metode terpilih.
5. **Data penerima** nama + HP dari akun, tampil, tidak bisa diubah di sini.
6. **`paymentStatus` tidak dikirim klien**; server mengisi `belum` (manual) atau `menunggu` (online); hanya toko (manual) atau webhook Midtrans (online) yang mengubahnya.
7. **Buat pesanan** + dialog konfirmasi akhir; loading + nonaktif anti double-submit; **isi form dipertahankan** saat error.
8. Error server (409 stok kurang, 409 toko tidak aktif, 400 validasi termasuk kombinasi `antar`+`Tunai`, 401/403 termasuk `PHONE_VERIFICATION_REQUIRED`) jelas; keranjang diperbarui; tidak ada partial success.
9. Belum login → `/masuk?next=...` lalu kembali ke checkout dengan keranjang utuh; akun Google tanpa HP terverifikasi → verifikasi HP (5.19) dengan `next` ke checkout; grup keranjang toko dikosongkan setelah sukses; → konfirmasi.

### 5.8 Konfirmasi pesanan (`/pelanggan/pesanan/:id/konfirmasi`, role `CUSTOMER`)

**Fitur:** banner sukses + **kode `RTS-...`** + Salin kode; status `pending`; nama toko + link; waktu WIB; item + total; tujuan/alamat/catatan/metode bayar; **kotak instruksi sesuai metode** — tunai (`ambil`): bayar tunai di kasir saat pengambilan; transfer manual: bayar di muka ke rekening toko di luar sistem (ditandai toko, tanpa unggah bukti); online: badge `paymentStatus`, tombol **"Bayar sekarang"** membuka Snap Midtrans sandbox (QRIS/VA) + peringatan batas 24 jam; kontak toko (HP telp, alamat) bila ada; tombol **Lihat pesanan** + **Kembali belanja**; hanya pemilik pesanan; tetap tampil reload; bila status sudah berubah tampil banner status terkini; 404 ramah; loading/error.

### 5.9 Pesanan saya (`/pelanggan/pesanan`, role `CUSTOMER`)

**Fitur:** chip status (Semua, `pending`, `diproses`, `selesai`, `dibatalkan`); filter tanggal; pencarian kode; **hanya pesanan milik pelanggan**; kartu/tabel kode, tanggal WIB, toko, jumlah item, total, `OrderStatusBadge`, "Lihat detail"; urut terbaru; pagination 10; jumlah hasil; Reset; filter & halaman tercermin URL; kosong "Belum ada pesanan" + "Mulai belanja"; loading/error; snapshot produk tetap.

### 5.10 Detail pesanan (`/pelanggan/pesanan/:id`, role `CUSTOMER`)

**Fitur:** kode, badge status, tanggal WIB, toko + link; rincian tujuan/alamat/catatan/metode bayar/`paymentStatus`/total; **item snapshot** (nama, jumlah, harga satuan, subtotal); **OrderTimeline** riwayat (dari, ke, waktu, catatan/alasan, pelaku); `completedAt`/`cancelledAt` + `cancelReason`; **banner penjelasan status** (`pending` "Menunggu toko memproses", `diproses`, `selesai`, `dibatalkan` + alasan);

- **banner pembayaran online** (bila metode online dan belum lunas): badge `paymentStatus`, sisa batas 24 jam, tombol **"Bayar sekarang"** ke Snap (halaman 5.17 untuk varian lengkap);
- **tombol "Pesanan diterima"** (`ConfirmReceiptButton` + dialog konfirmasi) hanya pada `antar` berstatus `diproses` milik sendiri → status `selesai` dan ulasan item terbuka; pada `ambil` tidak tampil (toko menandai selesai);
- **per item pada pesanan `selesai`:** tombol **"Beri ulasan"** bila belum diulas, atau label "Sudah diulas" + tombol **"Hapus ulasan"** (dialog konfirmasi) bila sudah — **tanpa tombol edit ulasan**;
- kotak instruksi bayar sesuai metode (tunai di kasir / transfer di muka / online); **Batalkan** hanya `pending` (`CancelOrderSheet` konfirmasi + **alasan opsional ≤300** + counter); **Pesan ulang** (Could); kembali; tidak ada edit pesanan; **stok kembali tepat sekali** saat dibatalkan; 409 + muat ulang; 403/404 tanpa data; status dimuat ulang berkala + saat tab aktif; loading/error. Produk yang dihapus tetap tampil snapshot.

### 5.11 Notifikasi (`/pelanggan/notifikasi`, role `CUSTOMER`)

**Fitur:** **NotificationBell** header badge (maks "99+"); dropdown 5 terbaru + "Lihat semua"; daftar judul, pesan singkat, waktu WIB, status baca, ikon jenis (dibuat, diproses, selesai, dibatalkan, pembayaran berhasil, auto-batal, chat masuk); filter Semua/Belum dibaca; klik → tandai dibaca + buka konteks terkait (detail pesanan untuk jenis pesanan/pembayaran, layar chat untuk chat masuk); **Tandai semua dibaca**; polling ~30 detik + saat tab aktif; pesanan hilang → daftar pesanan; **hanya notifikasi milik sendiri; in-app; tidak ada email/WhatsApp untuk notifikasi**; kosong; loading/error.

**Kondisi implementasi:** `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` sudah tersedia (B5); jenis pembayaran online berhasil, auto-batal 24 jam, dan chat masuk adalah target 2.3 (B8/B9).

### 5.12 Profil saya (`/pelanggan/profil`, role `CUSTOMER`)

**Fitur:** `ProfileCard` identitas (avatar inisial, nama, email, HP, role `CUSTOMER`, **metode login Email/Google**, **status verifikasi nomor HP**, status akun, tanggal daftar); form ubah **nama + nomor HP** + Simpan loading + toast + validasi; **email read-only**; tidak bisa ubah role/status/toko; perubahan tidak mengubah snapshot pesanan lama; pintasan **Pesanan saya** + **Notifikasi**; **Logout** (token hapus; keranjang lokal tetap); (Could) link ganti kata sandi + alamat tersimpan; error validasi per kolom; 400/409.

- **Kartu "Lengkapi nomor HP"** (`PhoneVerifyCard`) tampil menonjol untuk akun Google yang HP-nya kosong/belum terverifikasi, dengan keterangan transaksi terkunci sampai verifikasi selesai dan tombol menuju halaman 5.19; untuk akun Google, ganti nomor HP dilakukan lewat alur OTP (bukan simpan langsung); untuk akun Google-only tampil keterangan "Akun masuk via Google; tidak ada password lokal" pada pintasan ganti kata sandi.

**Kondisi implementasi:** `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/me/password` sudah tersedia (B6); status `phoneVerifiedAt` + alur OTP adalah target 2.3 (B10).

### 5.13 Ganti kata sandi (`/pelanggan/profil/password`, Could, role `CUSTOMER`)

**Fitur:** tiga kolom password lama/baru (8–72)/konfirmasi; show/hide; validasi kolom wajib, konfirmasi sama, baru ≠ lama; dialog konfirmasi; loading; error password lama salah (400); sukses form dikosongkan + toast; **tidak ada reset via email**; kebijakan sesi mengikuti auth. Untuk akun Google-only halaman ini menampilkan keadaan khusus "Akun masuk via Google; tidak ada password lokal" (tanpa form) dan tombol kembali ke profil.

### 5.14 State bersama dan halaman error (satu set)

- **Loading:** skeleton kartu/tabel/detail; "Menyiapkan data, mohon tunggu" cold start; tombol proses.
- **Empty:** ikon + judul + deskripsi + CTA (contoh "Belum ada toko", "Belum ada pesanan", "Tidak ada notifikasi", "Keranjang kosong").
- **Error:** "Gagal memuat data", "Periksa koneksi lalu coba lagi", **Coba lagi**; toast saat aksi gagal + data lama dipertahankan; isi form tidak hilang.
- **403:** "Akses ditolak" + kembali; (pelanggan tidak punya panel toko).
- **404:** toko/produk/pesanan/halaman tidak ditemukan + kembali.
- **Sesi berakhir:** `/masuk?next=...` + "Sesi Anda berakhir. Silakan masuk kembali."
- **Konflik 409:** pesan + muat ulang (pesanan sudah berubah; stok kurang; toko tidak aktif).
- **Gerbang HP belum terverifikasi (403 `PHONE_VERIFICATION_REQUIRED`):** banner/toast "Lengkapi nomor HP untuk melanjutkan transaksi" + tombol ke halaman 5.19 dengan `next` kembali ke konteks asal (checkout/chat/ulasan).
- **Pembayaran kedaluwarsa:** banner pembayaran menampilkan sisa batas 24 jam (mode hitung mundur ringan); setelah auto-batal tampilkan keadaan `dibatalkan` (alasan sistem, stok kembali) tanpa tombol bayar.
- **Moderasi ditahan:** kotak kuning di form ulasan (kategori alasan) dan bubble gagal kirim di chat (5.16) — bukan halaman error penuh; isian pengguna dipertahankan untuk diperbaiki.
- **Unggahan media:** progress per berkas + penolakan per berkas (format/ukuran/durasi/jumlah) inline; gagal jaringan → coba lagi tanpa menghapus pilihan.
- **Toast:** sukses hijau, gagal merah, info biru; ~4 detik; kanan atas desktop / bawah ponsel.
- **Dialog/BottomSheet:** judul, dampak, Batal + aksi jelas; **aksi berisiko tombol merah**; ponsel bottom sheet geser; desktop modal; fokus + Escape.
- **Satu tema & komponen** konsisten; format **Rupiah** integer; **WIB**; bahasa Indonesia; **tanpa emoji**; **tanpa banner iklan/promo**; UI sendiri tanpa template.

### 5.15 (Could) Tambahan opsional

- **P15 Pencarian produk lintas toko:** tab "Produk" di `/`; kartu produk + nama toko; hanya `isActive` + toko `aktif`; keranjang per toko; `GET /public/products`.
- **P13 Alamat tersimpan:** `/pelanggan/profil` bagian alamat; tambah/ubah/hapus/default; isi checkout `antar`; model `CustomerAddress` + endpoint `/me/addresses` (backend tersedia; UI belum dibuat).
- **P14 Pesan ulang:** tombol di detail pesanan; hanya produk ada + `isActive` + toko `aktif` + stok cukup; harga terbaru; pesanan lama tidak berubah (endpoint tersedia; tombol UI belum dipasang).

### 5.16 Chat pelanggan–pemilik (`/pelanggan/chat`, role `CUSTOMER`, moderasi AI)

**Tujuan:** berkomunikasi dengan **pemilik toko** (staf tidak membalas pada versi ini) seputar produk/pesanan tanpa membagikan kontak pribadi.

**Layout:** desktop dua kolom (daftar percakapan kiri + jendela chat kanan); ponsel daftar → jendela chat penuh dengan tombol kembali. Masuk dari tombol chat di halaman toko/produk/detail pesanan.

**Fitur:**

1. Daftar percakapan per toko: foto/nama toko, pesan terakhir, waktu WIB, badge belum dibaca.
2. Jendela chat teks: riwayat pesan (waktu, pengirim, indikator baca), input teks 1–1000 karakter + penghitung, tombol kirim (loading); **tidak ada tombol lampiran** gambar/video/suara/dokumen apa pun.
3. Banner peringatan sekali per percakapan: "Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar."
4. **Bubble gagal kirim (moderasi AI):** pesan terlarang tetap terlihat **hanya di layar pengirim** sebagai bubble setempat berstatus gagal (tampilan mirip gagal koneksi) dengan **ikon seru merah di sudut kanan bawah bubble**, tepat di bawahnya `SystemWarningBox` kuning: "Pesan diblokir otomatis demi keamanan dan perlindungan data pribadi…" Bubble gagal tidak tersimpan di server, tidak tampil ke penerima, tidak menambah unread, dan hilang saat percakapan dimuat ulang — pengirim memperbaiki teks lalu mengirim ulang sebagai pesan baru. Berlaku dua arah (pemilik yang melanggar melihat hal yang sama di layarnya).
5. Polling ringan 15–30 detik + saat tab kembali aktif; klik percakapan menandai pesan lawan dibaca; notifikasi chat masuk menaikkan badge lonceng (5.11).
6. Gerbang akses: tamu → `/masuk?next=/pelanggan/chat`; akun Google tanpa HP terverifikasi → verifikasi HP (5.19) dengan `next` kembali; percakapan orang lain 403/404 tanpa data.

**State khusus:** kosong "Belum ada percakapan" + tautan storefront; 429 "Terlalu banyak pesan, coba lagi sebentar"; pesan gagal tidak mengosongkan isian; toko nonaktif: percakapan lama tetap dapat dibaca, tanpa transaksi baru.

### 5.17 Status pembayaran online (`/pelanggan/pesanan/:id/pembayaran`, role `CUSTOMER`)

**Tujuan:** kepastian status pembayaran online tanpa mengubah alur status pesanan.

**Layout:** kartu ringkasan tagihan + banner batas waktu + riwayat status pembayaran; di ponsel satu kolom dengan aksi bawah menonjol.

**Fitur:**

1. Ringkasan: kode pesanan, toko, total, metode pembayaran, `paymentStatus` dengan `PaymentStatusBadge` (semua nilai v2.3).
2. Tombol **"Bayar sekarang"** membuka Snap Midtrans sandbox (QRIS/VA bank) bila `paymentStatus` `belum`/`menunggu`/`gagal`/`expired` dan pesanan belum final; tombol **"Cek status pembayaran"** memuat ulang status (polling bertahap).
3. `PaymentCountdownBanner`: sisa batas **24 jam** sejak pesanan dibuat; setelah lewat, keadaan berubah menjadi auto-batal (stok kembali, transaksi di-expire) tanpa tombol bayar.
4. Riwayat singkat status pembayaran (dibuat → menunggu → dibayar/gagal/expired/refund) dengan waktu WIB.
5. Bila Midtrans belum dikonfigurasi, tombol/opsi online tidak tampil dan halaman menjelaskan pembayaran dilakukan sesuai metode manual yang dipilih; bila pesanan `dibatalkan`/`selesai`, tidak ada aksi bayar atau buat transaksi baru.

**Perilaku:** pembayaran berhasil hanya mengubah `paymentStatus` menjadi `dibayar` (+notifikasi), status pesanan tetap sampai toko memproses; menutup popup tidak membatalkan pesanan (tombol Bayar sekarang tetap dapat dibuka selama belum 24 jam dan belum final).

### 5.18 Form rating dan ulasan produk (`/pelanggan/pesanan/:id/items/:itemId/ulasan`, role `CUSTOMER`)

**Tujuan:** pembeli yang berhak memberi rating/ulasan dari pesanan `selesai` (`antar`: sesudah "Pesanan diterima"; `ambil`: sesudah toko menandai selesai).

**Layout:** kartu produk snapshot di atas; form bintang/teks/media; ponsel satu kolom + tombol Kirim menonjol.

**Fitur:**

1. Ringkasan produk (nama snapshot, toko, jumlah, harga satuan) dan `StarRatingInput` 1–5 wajib dengan label teks pendamping (mis. 5 = "Sangat puas").
2. Teks ulasan opsional maks 1000 karakter + penghitung.
3. `MediaUploader`: hanya gambar/video — preview thumbnail/pemutar mini, hapus per berkas, progress unggah; batas selalu terlihat: gambar JPG/PNG/WebP ≤10 MB, video MP4/MOV/WebM ≤50 MB dan ≤60 detik, maks 2 video, maks 6 berkas. Bila Cloudinary belum dikonfigurasi, pemilih media tidak tampil/dinonaktifkan dengan catatan dan form tetap dapat dikirim tanpa media.
4. Alur kirim: minta signature backend → unggah langsung ke Cloudinary (progress per berkas) → kirim rating/teks/metadata media; dialog konfirmasi bila ada media; tombol loading/nonaktif anti-ganda; sukses → toast + kembali ke detail pesanan/produk dengan ulasan tampil.
5. **Kotak kuning moderasi:** teks yang ditahan moderasi AI (kontak pribadi/kata kasar) tidak tayang dan form menampilkan `SystemWarningBox` kuning berkategori alasan agar teks diperbaiki lalu dikirim ulang dari form yang sama.
6. **Tanpa edit:** ulasan terbit tidak memiliki mode edit di mana pun (termasuk membuka rute form ini menampilkan ulasan sendiri + tombol **Hapus ulasan** dengan dialog konfirmasi; sesudah hapus boleh menulis baru). Tombol **"Laporkan"** + dialog alasan tersedia pada ulasan terbit milik orang lain di daftar ulasan produk (5.5).

**State khusus:** tamu → login dengan `next` ke form; bukan pemilik/belum `selesai`/sudah ada ulasan aktif → penjelasan atau 403/404/409 yang ramah; berkas terlarang/berlebih ditolak inline per berkas; jaringan putus mempertahankan bintang/teks/pilihan media.

### 5.19 Verifikasi nomor HP OTP (`/pelanggan/profil/no-hp`, role `CUSTOMER`)

**Tujuan:** akun Google melengkapi nomor HP terverifikasi sebelum transaksi (pola aplikasi ojek/kurir), dan pergantian nomor HP selalu lewat OTP.

**Layout:** kartu tengah (ponsel penuh); langkah 1 nomor HP → langkah 2 kode OTP dalam kartu yang sama.

**Fitur:**

1. Kolom nomor HP Indonesia (8–20 karakter, boleh `+62`) + tombol **"Kirim kode OTP"** (loading/nonaktif); keterangan "Kode 6 digit dikirim via WhatsApp, berlaku 5 menit".
2. `OtpInput` enam kotak (fokus otomatis antar kotak), tombol **"Verifikasi"**, **"Kirim ulang kode"** berjeda antispam, dan sisa waktu kedaluwarsa tampil.
3. Error dekat kolom: format nomor salah, kode salah/kedaluwarsa, terlalu banyak percobaan (429), nomor sudah tertaut akun lain (409).
4. Sukses: toast, status profil menjadi "Nomor HP terverifikasi" (`phoneVerifiedAt` terisi), lalu diarahkan ke `next` semula (checkout/chat/ulasan) atau profil.
5. Keadaan sudah terverifikasi: nomor tersamar sebagian + badge terverifikasi; opsi **ganti nomor** mengulang seluruh alur OTP atas nomor baru.

**Perilaku/state khusus:** hanya pengguna login; akun password lama yang sudah punya nomor HP dari registrasi tidak digerbang sebelum transaksi kecuali saat mengganti nomor. Pengguna boleh menunda dan kembali ke halaman publik, tetapi checkout/chat/ulasan tetap mengarahkan kembali ke sini. Bila provider OTP belum dikonfigurasi tampilkan pesan "Verifikasi nomor HP sementara tidak tersedia" (kunci transaksi tidak dibuka diam-diam); gangguan jaringan mempertahankan nomor yang diketik + Coba lagi.

## 6. Prompt untuk Google Stitch

### 6.1 Global style prompt (satu tema, satu komponen)

Tempel prompt ini lebih dulu, lalu prompt halaman. **Semua halaman memakai tema & komponen yang sama.**

```text
Create a modern, mobile-first UI for "Ratis", an Indonesian UMKM (small business) platform, for the CUSTOMER role. ONE single light theme named "Ratis Customer Light" used across ALL screens, no dark mode, no per-page color variations. Design primarily at 390x844, responsive at 1440x900. Calm, trustworthy, simple shopping feel. Background #F8FAFC, white cards, 1px #E2E8F0 borders, 16px card radius, 12px input/button radius, subtle shadows. Primary teal-green #0F766E, hover #115E59, soft #CCFBF1. Text #0F172A, muted #64748B. Order status colors: pending amber #F59E0B on #FEF3C7, diproses blue #2563EB on #DBEAFE, selesai green #22C55E on #DCFCE7, dibatalkan red #EF4444 on #FEE2E2. Stock badges: low-stock amber #D97706 on #FFFBEB, out-of-stock red #DC2626 on #FEE2E2. Info blue #2563EB, danger #DC2626, success #16A34A. Typography Plus Jakarta Sans, headings 600/700, body 400, price/total bold, Indonesian UI copy. Lucide outline icons, no emojis. ONE consistent component set across all screens: header with logo/search/cart badge/notification bell/profile or Masuk-Daftar, buttons (primary, secondary, ghost, danger, loading), inputs with visible labels, shop card, product card, order card, cart group/item, order status badge + stepper + timeline, notification item + bell, toast, confirm dialog/bottom sheet, skeleton, empty state, error state, 403/404, session expired, pagination, chip filter, qty stepper, sticky action bar, Google sign-in button, OTP phone verification card, star rating summary + distribution bars, masked reviewer cards, review media gallery/uploader, report dialog, chat bubbles including a failed-send bubble with a red exclamation icon at its bottom-right corner and a yellow system warning box directly below it, payment method radio cards (cash only for pickup, prepaid manual transfer, online QRIS/VA with 24-hour countdown), "Pesanan diterima" confirm-receipt button. No sidebar shop panel. Payment guidance must distinguish the methods: cash at the shop counter only for pickup, prepaid manual bank transfer outside the app with no proof upload, or online payment via Midtrans sandbox using QRIS or bank virtual account with a 24-hour payment limit; payment status is shown separately from order status and chosen only by the shop (manual) or the payment webhook (online), never by the customer. Accessible contrast, visible focus rings, 44px touch targets. No dark mode, no ad banners, no promotional material, original design (no template).
```

### 6.2 Prompt per halaman

#### 6.2.1 Beranda / storefront

```text
Using the global Ratis Customer style, design the public storefront home at 390x844 and 1440x900. Top header with Ratis logo, store search, cart icon with badge, and "Masuk" + "Daftar" buttons. Title "Temukan UMKM di sekitar Anda", short informative subtitle (no promo), search input "Cari toko", horizontal category chips, grid of shop cards. Each shop card shows a square photo placeholder, shop name, one-line description, product count, and a "Lihat toko" secondary button. Show "Urutkan: Terbaru", pagination "1-10 dari N", result count, reset. Only active shops. Include a "Toko | Produk" tab variant (Could) whose product cards also show a star icon, one-decimal average rating, and review count (or "Belum ada penilaian"), empty state "Belum ada toko yang cocok" with reset, skeleton loading, error with retry, and cold-start "Menyiapkan data, mohon tunggu". No ads or promotional banners. Indonesian copy.
```

#### 6.2.2 Login

```text
Using the global Ratis Customer style, design the shared login screen "Masuk" at 390x844 and 1440x900. Centered white card with Ratis logo, title "Masuk", subtitle for customers, labeled email field, password field with show/hide, full-width primary button "Masuk" with loading spinner, inline error alert area, "Terlalu banyak percobaan" variant, session-expired message, divider "atau", a white "Masuk dengan Google" button with the Google G mark, link "Daftar sebagai pelanggan", note it works for all roles with redirect after login (Google accounts without a verified phone number continue to phone OTP verification). No sidebar. Accessible focus states. Indonesian copy.
```

#### 6.2.3 Registrasi pelanggan

```text
Using the global Ratis Customer style, design the customer registration screen "Daftar" at 390x844 and 1440x900. White card, Ratis logo, title "Buat akun pelanggan", note "Tidak perlu membuat toko". Five labeled fields: Nama, Email, Nomor HP, Password, Konfirmasi password, with inline validation, password requirement hint, show/hide buttons, and full-width primary button "Daftar" with loading. Inline server errors including "Email sudah terdaftar". Divider "atau" plus a white "Masuk dengan Google" button as form alternative. Link "Sudah punya akun? Masuk". Success state redirect. No shop fields, no ads. Indonesian copy.
```

#### 6.2.4 Halaman toko

```text
Using the global Ratis Customer style, design the shop page at 390x844 and 1440x900. Shop header: square photo placeholder, shop name "Kopi Nusantara", description, address, public phone, green "Aktif" badge. Toolbar: search "Cari produk", category chips, sort. Grid of product cards: photo, name, category, price "Rp22.000", star rating "4.9 (128 ulasan)" or "Belum ada penilaian", stock "12", status badges "Stok menipis"/"Stok habis", and "Tambah ke keranjang" button (disabled when out of stock). A chat icon button to message the shop owner. Back to storefront. Empty catalog, search no-results, 404 shop state, skeleton. No private contact info, no promo. Indonesian copy.
```

#### 6.2.5 Detail produk

```text
Using the global Ratis Customer style, design the product detail page at 390x844 and 1440x900. Breadcrumb, square photo, name "Kopi Susu Gula Aren", category "Minuman", price "Rp22.000", stock "12", unit, minStock, description, shop name link. Quantity stepper with +/- (1..stock, max 99). Sticky bottom bar on mobile with primary "Tambah ke keranjang" and secondary "Pesan sekarang". Stock badges. A chat button to the shop owner. Below the description, a rating summary card (big one-decimal average, total reviews, 5-to-1 distribution bars) and a public review list: masked reviewer name "Budi S.", stars, text, small photo/video thumbnails, WIB timestamps, pagination, a "Laporkan" flag action for signed-in users, and a "Tulis ulasan" button; empty state "Belum ada penilaian". Small informative note that payment methods are chosen at checkout (cash pickup only, prepaid transfer, or online QRIS/VA). 404 and out-of-stock variants. Indonesian copy.
```

#### 6.2.6 Keranjang

```text
Using the global Ratis Customer style, design the cart page "Keranjang" at 390x844 and 1440x900. Items grouped per shop in white cards. Each item: photo, name, price, stock, quantity stepper, subtotal, remove button. Warnings for changed price/stock or unavailable product. Per-shop total and primary "Checkout" per shop, "Kosongkan toko ini". Cart count badge in header. Guest-friendly public cart with a hint that checkout requires sign-in (and phone verification for Google accounts). Empty cart with "Mulai belanja". One order per shop note. Indonesian copy.
```

#### 6.2.7 Checkout

```text
Using the global Ratis Customer style, design the checkout page at 390x844 and 1440x900. Order summary of items + total, re-validated. Radio "Ambil di tempat" / "Kirim ke alamat"; address field appears and is required when "Kirim". Optional note with character counter. Payment options as selectable cards: "Bayar tunai di kasir" (only enabled for pickup, disabled/hidden with a "bayar di muka wajib" explanation for delivery), "Transfer manual di muka" (info: paid to the shop's bank account outside the app, no proof upload, marked paid by the shop), and "Bayar online (Midtrans)" with QRIS / bank virtual account choices and an amber 24-hour payment-limit warning; COD is not offered. Read-only recipient name and phone from account. Full-width primary "Buat pesanan" with confirmation dialog and loading. Sticky summary + total. Error states for stock/shop/validation/payment-combination. No card number fields in the app. Indonesian copy.
```

#### 6.2.8 Konfirmasi pesanan

```text
Using the global Ratis Customer style, design the order confirmation page at 390x844 and 1440x900. Success banner, order code "RTS-20261123-XXXX" with copy button, amber "Pending" badge, shop name link, timestamp. Items + total. Fulfillment, address, note, payment method and payment status badge. One highlighted instruction panel that adapts to the chosen method: cash at the shop counter for pickup, prepaid manual transfer to the shop account (marked paid by the shop, no upload), or a big "Bayar sekarang" button opening the Midtrans sandbox popup (QRIS/VA) with a 24-hour limit warning; shop phone (tel link) and address when available. Buttons "Lihat pesanan" + "Kembali belanja". Same single theme. Indonesian copy.
```

#### 6.2.9 Pesanan saya

```text
Using the global Ratis Customer style, design the customer order history "Pesanan saya" at 390x844 and 1440x900. Status chips Semua/Pending/Diproses/Selesai/Dibatalkan, date range, order code search, reset. Mobile cards / desktop table: code, date WIB, shop, item count, total Rupiah, status badge, "Lihat detail". Newest first, pagination 10, count. Empty "Belum ada pesanan" with "Mulai belanja", filter empty + reset, loading skeleton, error. Only own orders. Indonesian copy.
```

#### 6.2.10 Detail pesanan

```text
Using the global Ratis Customer style, design the order detail page at 390x844 and 1440x900. Header back, order code, status badge, date. Cards: details (fulfillment, address, note, payment method, payment status, total), shop link, item snapshot list (name, qty, unit price, subtotal), and a vertical status timeline (from, to, time, note/reason, actor) with completedAt/cancelledAt. Status banner. Payment card showing method and payment status badge; for unpaid online orders a "Bayar sekarang" button with remaining 24-hour limit. A primary "Pesanan diterima" button with confirmation dialog only for delivered-to-home orders in "diproses" status. For completed orders, per-item "Beri ulasan" buttons (or "Sudah diulas" with a delete-review action, never an edit button). Destructive danger outline button "Batalkan" only when pending, opening a bottom sheet with optional reason textarea + 300 char counter and confirm. "Pesan ulang" optional. No order edit. 409 refresh, 403/404. Indonesian copy.
```

#### 6.2.11 Notifikasi

```text
Using the global Ratis Customer style, design the customer notification center at 390x844 and 1440x900. Bell with unread badge (99+). Dropdown with 5 latest + "Lihat semua". Page: title, filters Semua/Belum dibaca, list items with icon (created/processed/completed/cancelled/payment success/auto-cancelled/chat message), title, short message, WIB time, unread dot, link to the related order or chat; "Tandai semua dibaca". Only own notifications, in-app. Empty "Belum ada notifikasi", loading, error. Indonesian copy.
```

#### 6.2.12 Profil saya & ganti kata sandi

```text
Using the global Ratis Customer style, design the customer profile page at 390x844 and 1440x900. Identity card: initials avatar, name, read-only email, phone, role "Pelanggan", login method (Email/Google), phone verification status badge, account status, join date. A highlighted "Lengkapi nomor HP" card with shield-phone icon linking to OTP verification when the phone is missing/unverified. Edit form for name and phone with validation + save loading + toast (Google phone changes go through OTP). Links to orders and notifications. Logout button. (Could) saved addresses + change password section; for Google-only accounts the password area instead shows a note that the account signs in with Google and has no local password. Separate "Ganti kata sandi" screen with current/new/confirm password, show/hide, confirmation dialog, inline errors. Indonesian copy.
```

#### 6.2.13 State bersama dan halaman error

```text
Using the global Ratis Customer style, design a reusable set of states and overlays on one theme: skeleton loading, empty state with CTA, error state "Gagal memuat data" + retry, 403 "Akses ditolak", 404 "Halaman tidak ditemukan", session expired + return-to-login, success/error/info toasts, confirm dialog/bottom sheet with cancel + clear action (danger red for risky), stock warning, order status badges, payment note. Consistent typography, spacing, Indonesian copy, accessible. No promo, no extra theme.
```

#### 6.2.14 Chat dengan pemilik (layar baru v2.3)

```text
Using the global Ratis Customer style, design the customer-to-shop-owner chat at 390x844 and 1440x900. Desktop: conversation list on the left (shop photo, name, last message, WIB time, unread badge) and chat window on the right; mobile: full-screen chat with back button. Text-only thread with sent/received bubbles, read receipts, and a text input with character counter and send button — absolutely no attachment button. One-time yellow warning banner "Dilarang membagikan kontak pribadi, mengirim gambar/video, atau berkata kasar." IMPORTANT variant: a blocked message stays visible only in the sender's session as a failed-send bubble (muted style) with a small red exclamation icon at the bubble's bottom-right corner, and directly below it a yellow system warning box explaining the message was auto-blocked for safety and private-data protection; the recipient never sees it. Empty state "Belum ada percakapan". Indonesian copy, no emojis.
```

#### 6.2.15 Status pembayaran online (layar baru v2.3)

```text
Using the global Ratis Customer style, design the online payment status page at 390x844 and 1440x900. Bill summary card: order code with copy, shop link, total, payment method, and a payment status badge (variants: Belum amber, Menunggu blue, Dibayar green, Gagal/expired muted red, Refund purple, always with text label). A prominent "Bayar sekarang" primary button opening a Midtrans-style sandbox sheet offering QRIS and bank choose VA, a countdown banner "Selesaikan pembayaran dalam 24 jam" with clock icon, a "Cek status pembayaran" secondary button, and a short payment-status history timeline with WIB times. Show expired and failed variants with a retry/new-transaction action, and a cancelled-order variant with no payment actions. Note that paying does not change the order status. Indonesian copy.
```

#### 6.2.16 Form ulasan produk (layar baru v2.3)

```text
Using the global Ratis Customer style, design the product review form at 390x844 and 1440x900, reached from a completed order. Product snapshot header (photo, name, shop, quantity, unit price). Large tappable 1-5 star rating input with text labels ("Sangat buruk" to "Sangat puas"), optional review textarea with 1000-character counter, and a media picker area with image/video thumbnails, play overlay on videos, remove buttons, and helper text "Gambar maks 10 MB; video maks 50 MB/60 detik, maks 2 video". Show an upload-progress variant and a rejected-file inline error variant. Include the moderated variant: after submitting flagged text, the form stays open with a yellow warning box explaining the review was held for containing private contact or abusive words so the user can edit and resend. Full-width "Kirim ulasan" with loading state. Also show the already-reviewed state: read-only own review with a "Hapus ulasan" danger action and NO edit button anywhere. Indonesian copy, no emojis.
```

#### 6.2.17 Verifikasi nomor HP OTP (layar baru v2.3)

```text
Using the global Ratis Customer style, design the phone verification screen at 390x844 and 1440x900. Centered card with a shield/phone icon, title "Verifikasi nomor HP", explanation that a verified number is required before checkout, chat, and reviews. Step 1: labeled Indonesian phone field ("+62 ...") and full-width "Kirim kode OTP" button with note "Kode dikirim via WhatsApp, berlaku 5 menit". Step 2 variant: six separate OTP code boxes with auto-advance, countdown timer, "Kirim ulang kode" with cooldown, "Verifikasi" primary button, and inline errors (wrong code, expired, too many attempts). Success variant: green check, "Nomor HP terverifikasi", then continue button. Also show the already-verified state with a partially masked number "+62 ••• ••• 7890" and a "Ganti nomor" option. Indonesian copy, accessible focus rings.
```

### 6.3 Tips memakai Stitch

- Buat satu layar per prompt; tempel global prompt lebih dulu; pertahankan tema & komponen satu setiap iterasi.
- Varian ponsel 390px lebih dulu, lalu desktop 1440px.
- Iterasi pendek: "more whitespace", "larger touch targets", "card layout", "sticky action bar".
- Data contoh Indonesia realistis (toko, produk, kode `RTS-...`); nomor HP publik toko saja.
- Jangan menempel kode Mermaid; Mermaid hanya dokumentasi.
- Jangan menambah menu panel toko; jangan menambah banner iklan/promo; teks informatif; UI sendiri tanpa template; tidak ada emoji.
- Pertahankan pemisahan metode bayar (tunai khusus ambil / transfer manual di muka tanpa unggah bukti / online QRIS-VA sandbox dengan batas 24 jam) dan prinsip `paymentStatus` tidak pernah dikirim/diubah klien; customer-facing copy tidak boleh menjanjikan satu metode untuk semua checkout.

## 7. Checklist handoff desain

- [ ] Satu tema "Ratis Customer Light" + satu set komponen dipakai semua halaman; tidak ada dark mode; identitas Ratis sama dengan panel lain.
- [ ] Halaman `/`, `/masuk`, `/daftar`, `/toko/:slug`, `/toko/:slug/produk/:id`, `/keranjang`, `/pelanggan/checkout/:shopSlug`, `/pelanggan/pesanan/:id/konfirmasi`, `/pelanggan/pesanan`, `/pelanggan/pesanan/:id`, `/pelanggan/pesanan/:id/pembayaran`, `/pelanggan/pesanan/:id/items/:itemId/ulasan`, `/pelanggan/notifikasi`, `/pelanggan/profil`, `/pelanggan/profil/no-hp`, `/pelanggan/profil/password`, `/pelanggan/chat`.
- [ ] Rute publik di `/`; `/masuk?next=...`; tanpa token → login; role `CUSTOMER`.
- [ ] State loading, empty, error, 403, 404, 409, sesi berakhir.
- [ ] Dialog konfirmasi aksi berisiko (batalkan pesanan, hapus keranjang, kosongkan toko, ganti password); aksi destruktif merah.
- [ ] `OrderStatusBadge`, `StockBadge`, `OrderStatusStepper`, `OrderTimeline`, `NotificationBell`, `PaymentNoteCard`, `PaymentMethodRadioGroup`, `PaymentCountdownBanner`, `QtyStepper`, `CartGroup`, `StickyActionBar`, `GoogleButton`, `OtpInput`, `PhoneGateBanner`, `StarRatingInput`, `RatingSummaryCard`, `ReviewCard`, `MediaUploader`, `ReportDialog`, `ChatBubble` (termasuk varian gagal kirim), `SystemWarningBox` (kuning), `ConfirmReceiptButton`.
- [ ] `pending`/`diproses`/`selesai`/`dibatalkan` warna konsisten; `Stok menipis`/`Stok habis`; `paymentStatus` (`belum`/`menunggu`/`dibayar`/`gagal`/`expired`/`refund`) tampil terpisah dari status pesanan.
- [ ] Kombinasi bayar terkunci di UI: Tunai hanya `ambil`; `antar` wajib di muka; Online QRIS/VA sandbox dengan peringatan 24 jam; manual tanpa unggah bukti (ditandai toko "Tandai Dibayar"); `paymentStatus` tidak dikirim/diubah klien; tidak ada pengembalian dana otomatis.
- [ ] Pelanggan hanya `pending -> dibatalkan` pesanan sendiri (alasan opsional ≤300, stok kembali sekali) dan `diproses -> selesai` khusus `antar` lewat "Pesanan diterima".
- [ ] Rating agregat + ulasan publik (nama tersamar, media gambar/video, Laporkan); ulasan tanpa edit (hanya hapus); moderasi AI dengan kotak kuning; batas media gambar ≤10 MB, video ≤50 MB/60 detik maks 2, total maks 6; fallback teks-saja bila Cloudinary belum dikonfigurasi.
- [ ] Chat hanya dengan pemilik, wajib login; pesan terlarang tampil sebagai bubble gagal kirim berikon seru merah + kotak kuning hanya di pengirim, tanpa tombol lampiran.
- [ ] Google button di `/masuk` & `/daftar`; akun Google tanpa HP terverifikasi digerbang ke verifikasi OTP sebelum checkout/chat/ulasan (`PHONE_VERIFICATION_REQUIRED`).
- [ ] Notifikasi in-app (pesanan, pembayaran, auto-batal, chat masuk); badge; tandai dibaca; polling; tidak ada email/WhatsApp untuk notifikasi.
- [ ] Keranjang lokal per toko `ratis_cart_v1`; satu pesanan satu toko; stok & harga divalidasi ulang; total server.
- [ ] Layout ponsel 390px + desktop 1440px; sticky action bar; 44px target; kontras; focus; label; bahasa Indonesia; format Rupiah + WIB.
- [ ] **Tanpa banner iklan/promosi; UI dibuat sendiri tanpa template.**
- [ ] Tidak ada menu panel toko/keuangan; tidak ada edit pesanan; tidak ada emoji.

## 8. Asumsi dan catatan

- Palet warna, font, radius usulan awal boleh disesuaikan brand Ratis, **tetapi konsisten lintas halaman (satu tema)**; tidak ada dark mode versi pertama.
- Ikon Lucide; teks UI bahasa Indonesia; prompt Stitch bahasa Inggris, UI copy tetap Indonesia.
- Halaman Could (alamat tersimpan P13, pesan ulang P14, cari produk lintas toko P15, ganti kata sandi P12) opsional.
- Pembayaran manual di luar sistem (tunai khusus `ambil`/transfer di muka, tanpa unggah bukti; `paymentStatus` server `belum` diubah toko lewat "Tandai Dibayar") dan pembayaran online via **Midtrans sandbox satu akun individu tim** (QRIS/VA, `paymentStatus` `menunggu` → dari webhook; belum dibayar 24 jam auto-batal). Tidak ada settlement production/per toko pada versi ini.
- **Kondisi implementasi backend:** B1–B7 sudah tersedia (`POST /auth/register-customer`, `POST /auth/login` izinkan `CUSTOMER`, `CreateOrderDto` lengkap bukan `paymentStatus`, `/orders/me...`, notifikasi pelanggan, profil + ganti sandi, alamat tersimpan backend, pesan ulang backend, storefront `/public/*` + `POST /orders`). Target 2.3 yang belum dibuat: Midtrans sandbox + kunci kombinasi + auto-batal 24 jam + konfirmasi diterima (B8), moderasi AI chat (B9), Google + OTP HP (B10), rating/ulasan/media (B11), serta UI alamat tersimpan (P13) dan tombol pesan ulang (P14). Lihat `PRD_Ratis_Role_Pelanggan_v2.md` bagian 1.3 & 11 dan `Flowchart dan Alur Role Pelanggan.md` bagian 21–26.
- Frontend React 19 + Vite + Tailwind + react-router + react-query; ikon `lucide-react`; konsisten dengan panel role lain.
- Alur lengkap ada di `Flowchart dan Alur Role Pelanggan.md`, aturan bisnis + API + rute di `PRD_Ratis_Role_Pelanggan_v2.md`.
