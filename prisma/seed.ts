import 'dotenv/config';
import {
  AdminAction,
  FinancePaymentMethod,
  FinanceTransactionSource,
  FinanceTransactionType,
  NotificationType,
  OrderStatus,
  PrismaClient,
  ProductEtalaseStatus,
  ShopStatus,
  StaffStatus,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

function daysAgo(n: number, hour = 10, minute = 0) { const date = new Date(); date.setDate(date.getDate() - n); date.setHours(hour, minute, 0, 0); return date; }
function addMinutes(date: Date, minutes: number) { return new Date(date.getTime() + minutes * 60 * 1000); }
function slugify(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }
function mapStaffStatus(s: string): StaffStatus { return s === 'Nonaktif' ? StaffStatus.Nonaktif : StaffStatus.Aktif; }
function mapEtalase(s: string): ProductEtalaseStatus { return s === 'nonaktif' ? ProductEtalaseStatus.nonaktif : ProductEtalaseStatus.aktif; }
function mapFinanceType(s: string) { return s === 'income' ? FinanceTransactionType.income : FinanceTransactionType.expense; }
function mapFinanceSource(s: string) { return s === 'otomatis' ? FinanceTransactionSource.otomatis : FinanceTransactionSource.manual; }
function mapFinanceMethod(s?: string): FinancePaymentMethod | null {
  const v = (s || '').toLowerCase();
  if (v.includes('qris')) return FinancePaymentMethod.qris;
  if (v.includes('transfer') || v.includes('bank')) return FinancePaymentMethod.transfer;
  if (v.includes('kas') || v.includes('tunai') || v.includes('cash')) return FinancePaymentMethod.kas;
  return null;
}

type ShopSeed = { email: string; ownerName: string; shopName: string; slug: string; status: ShopStatus; nib: string | null; description: string; phone: string; address: string; createdAt: Date; statusReason: string | null; };
const ownerDefs: ShopSeed[] = [
  { email: 'owner.pending1@ratis.id', ownerName: 'Sari Wulandari', shopName: 'Warung Bu Sari', slug: 'warung-bu-sari', status: ShopStatus.pending, nib: null, description: 'Warung makan rumahan dengan menu masakan Jawa sehari-hari, melayani pesanan nasi kotak dan katering kecil.', phone: '0812-3344-5566', address: 'Jl. Kebon Jeruk No. 14, RT 03/RW 02, Bantul, D.I. Yogyakarta', createdAt: daysAgo(0,8,15), statusReason: null },
  { email: 'owner.pending2@ratis.id', ownerName: 'Ahmad Subagyo', shopName: 'Kripik Tempe Barokah', slug: 'kripik-tempe-barokah', status: ShopStatus.pending, nib: '1234567890123', description: 'Produsen camilan tempe dan keripik singkong dengan bahan baku lokal, cocok untuk oleh-oleh.', phone: '0813-2211-8899', address: 'Jl. Raya Malang No. 88, Kab. Malang, Jawa Timur', createdAt: daysAgo(1,14,5), statusReason: null },
  { email: 'owner.kopinusantaralestari@lapaku.id', ownerName: 'Bagas Pratama', shopName: 'Kopi Nusantara Lestari', slug: 'kopi-nusantara-lestari', status: ShopStatus.aktif, nib: '1234567890124', description: 'Kedai kopi yang menyediakan biji kopi single origin dari petani Gayo, Lampung, dan Toraja.', phone: '0821-9988-1234', address: 'Jl. Braga No. 21, Kota Bandung, Jawa Barat', createdAt: daysAgo(45,9,30), statusReason: null },
  { email: 'owner.aktif2@ratis.id', ownerName: 'Sekar Ayu', shopName: 'Batik Sekar Wangi', slug: 'batik-sekar-wangi', status: ShopStatus.aktif, nib: '1234567890125', description: 'Pengrajin batik tulis dan cap dengan motif tradisional Solo, menerima pesanan seragam dan kain panjang.', phone: '0857-1122-3344', address: 'Jl. Slamet Riyadi No. 102, Kota Surakarta, Jawa Tengah', createdAt: daysAgo(60,11,0), statusReason: null },
  { email: 'owner.aktif3@ratis.id', ownerName: 'Dewi Lestari', shopName: 'Keripik Tempe Mbok Nem', slug: 'keripik-tempe-mbok-nem', status: ShopStatus.aktif, nib: '1234567890126', description: 'Camilan keripik tempe dan pisang dengan resep keluarga, digoreng harian tanpa pengawet.', phone: '0819-7766-0099', address: 'Jl. Soekarno Hatta No. 45, Kota Malang, Jawa Timur', createdAt: daysAgo(30,8,45), statusReason: null },
  { email: 'owner.ditolak@ratis.id', ownerName: 'Elly Kusnadi', shopName: 'Dapur Oma Elly', slug: 'dapur-oma-elly', status: ShopStatus.ditolak, nib: '1234567890127', description: 'Katering rumahan untuk acara keluarga dan kantor.', phone: '0812-0000-1122', address: 'Jl. Pajajaran No. 5, Kota Bogor, Jawa Barat', createdAt: daysAgo(7,10,20), statusReason: 'Alamat usaha belum lengkap dan nomor kontak tidak dapat dihubungi saat verifikasi.' },
  { email: 'owner.nonaktif@ratis.id', ownerName: 'Nur Aisyah', shopName: 'Toko Berkah Jaya', slug: 'toko-berkah-jaya', status: ShopStatus.nonaktif, nib: '1234567890128', description: 'Toko sembako dan kebutuhan rumah tangga harian.', phone: '0813-4455-6677', address: 'Jl. Margonda Raya No. 210, Kota Depok, Jawa Barat', createdAt: daysAgo(90,9,10), statusReason: 'Melanggar ketentuan platform: ditemukan indikasi pesanan fiktif berulang.' },
];

const categoryData = [
  { name: 'Makanan', slug: 'makanan' }, { name: 'Minuman', slug: 'minuman' }, { name: 'Kerajinan', slug: 'kerajinan' },
  { name: 'Fashion', slug: 'fashion' }, { name: 'Pertanian', slug: 'pertanian' }, { name: 'Jasa', slug: 'jasa' },
];
type ProductSeed = { shopSlug: string; categorySlug: string; name: string; price: number; stock: number };
const productDefs: ProductSeed[] = [
  { shopSlug: 'kopi-nusantara-lestari', categorySlug: 'minuman', name: 'Kopi Arabika Gayo 200g', price: 45000, stock: 50 },
  { shopSlug: 'kopi-nusantara-lestari', categorySlug: 'minuman', name: 'Kopi Robusta Lampung 200g', price: 38000, stock: 40 },
  { shopSlug: 'kopi-nusantara-lestari', categorySlug: 'minuman', name: 'Cold Brew Botol 250ml', price: 25000, stock: 30 },
  { shopSlug: 'batik-sekar-wangi', categorySlug: 'fashion', name: 'Batik Tulis Motif Parang', price: 320000, stock: 10 },
  { shopSlug: 'batik-sekar-wangi', categorySlug: 'kerajinan', name: 'Selendang Batik Sutra', price: 120000, stock: 15 },
  { shopSlug: 'batik-sekar-wangi', categorySlug: 'fashion', name: 'Kemeja Batik Pria Lengan Panjang', price: 185000, stock: 12 },
  { shopSlug: 'keripik-tempe-mbok-nem', categorySlug: 'makanan', name: 'Keripik Tempe Original 250g', price: 18000, stock: 100 },
  { shopSlug: 'keripik-tempe-mbok-nem', categorySlug: 'makanan', name: 'Keripik Pisang Cokelat 200g', price: 22000, stock: 80 },
  { shopSlug: 'keripik-tempe-mbok-nem', categorySlug: 'makanan', name: 'Keripik Singkong Balado 200g', price: 16000, stock: 90 },
  { shopSlug: 'warung-bu-sari', categorySlug: 'makanan', name: 'Nasi Kotak Ayam Bakar', price: 35000, stock: 24 },
  { shopSlug: 'warung-bu-sari', categorySlug: 'makanan', name: 'Nasi Kotak Rendang', price: 40000, stock: 2 },
  { shopSlug: 'dapur-oma-elly', categorySlug: 'makanan', name: 'Paket Katering Tumpeng Mini', price: 150000, stock: 8 },
  { shopSlug: 'toko-berkah-jaya', categorySlug: 'makanan', name: 'Beras Premium 5kg', price: 72000, stock: 0 },
  { shopSlug: 'kopi-nusantara-lestari', categorySlug: 'minuman', name: 'Kopi Arabika Gayo Edisi Terbatas', price: 68000, stock: 12 },
];

const extraUsers = [
  { email: 'staff1@ratis.id', name: 'Bagus Anugrah', role: UserRole.STAFF, shopSlug: 'kopi-nusantara-lestari' },
  { email: 'staff2@ratis.id', name: 'Siti Rahayu', role: UserRole.STAFF, shopSlug: 'batik-sekar-wangi' },
  { email: 'cust1@ratis.id', name: 'Dian Nugraha', role: UserRole.CUSTOMER, shopSlug: null },
  { email: 'cust2@ratis.id', name: 'Maya Hapsari', role: UserRole.CUSTOMER, shopSlug: null },
  { email: 'cust3@ratis.id', name: 'Rizky Ramadhan', role: UserRole.CUSTOMER, shopSlug: null },
];

function loadLegacy() {
  const p = path.join(process.cwd(), 'prisma', 'owner-legacy-seed.parsed.json');
  if (!fs.existsSync(p)) return { products: [], orders: [], staff: [], finance: [] };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
async function main() {
  const adminEmail = (process.env.ADMIN_SEED_EMAIL || 'admin@lapaku.id').toLowerCase();
  const adminPass = process.env.ADMIN_SEED_PASSWORD || 'Admin123!';
  const passwordHash = await bcrypt.hash(adminPass, 10);
  const defaultHash = await bcrypt.hash('Password123!', 10);
  const legacy = loadLegacy();

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: 'Admin Ratis', role: UserRole.ADMIN, isActive: true, passwordHash },
    create: { email: adminEmail, name: 'Admin Ratis', role: UserRole.ADMIN, isActive: true, passwordHash },
  });

  const categories: Record<string, { id: string; createdAt: Date }> = {};
  for (const category of categoryData) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, isActive: true },
      create: { name: category.name, slug: category.slug, isActive: true },
    });
    categories[category.slug] = saved;
  }

  const shops: Record<string, { shop: any; owner: any }> = {};
  for (const def of ownerDefs) {
    const owner = await prisma.user.upsert({
      where: { email: def.email },
      update: { name: def.ownerName, role: UserRole.OWNER, isActive: true, passwordHash: defaultHash },
      create: { email: def.email, name: def.ownerName, role: UserRole.OWNER, isActive: true, passwordHash: defaultHash },
    });
    const verified = def.status !== ShopStatus.pending;
    const shop = await prisma.shop.upsert({
      where: { ownerId: owner.id },
      update: { name: def.shopName, slug: def.slug, description: def.description, phone: def.phone, address: def.address, nib: def.nib, status: def.status, statusReason: def.statusReason, verifiedById: verified ? admin.id : null, verifiedAt: verified ? def.createdAt : null, createdAt: def.createdAt },
      create: { ownerId: owner.id, name: def.shopName, slug: def.slug, description: def.description, phone: def.phone, address: def.address, nib: def.nib, status: def.status, statusReason: def.statusReason, verifiedById: verified ? admin.id : null, verifiedAt: verified ? def.createdAt : null, createdAt: def.createdAt },
    });
    shops[def.slug] = { shop, owner };

    const historyCount = await prisma.shopStatusHistory.count({ where: { shopId: shop.id } });
    if (historyCount === 0) {
      await prisma.shopStatusHistory.create({ data: { shopId: shop.id, fromStatus: null, toStatus: ShopStatus.pending, reason: null, changedById: null, createdAt: def.createdAt } });
      if (def.status !== ShopStatus.pending) {
        await prisma.shopStatusHistory.create({ data: { shopId: shop.id, fromStatus: ShopStatus.pending, toStatus: def.status, reason: def.statusReason, changedById: admin.id, createdAt: addMinutes(def.createdAt, 60 * 24) } });
      }
    }
  }

  for (const user of extraUsers) {
    const staffShopId = user.shopSlug ? shops[user.shopSlug]?.shop.id : null;
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role, isActive: true, passwordHash: defaultHash, staffShop: staffShopId ? { connect: { id: staffShopId } } : { disconnect: true } },
      create: { email: user.email, name: user.name, role: user.role, isActive: true, passwordHash: defaultHash, ...(staffShopId ? { staffShop: { connect: { id: staffShopId } } } : {}) },
    });
  }
  for (const def of productDefs) {
    const shop = shops[def.shopSlug]?.shop; const category = categories[def.categorySlug]; if (!shop || !category) continue;
    const existing = await prisma.product.findFirst({ where: { shopId: shop.id, name: def.name } });
    if (existing)
      await prisma.product.update({ where: { id: existing.id }, data: { categoryId: category.id, price: def.price, stock: def.stock, isActive: true, detail: 'per item', stockUnit: 'pcs', minStock: 5, etalaseStatus: ProductEtalaseStatus.aktif } });
    else
      await prisma.product.create({ data: { shopId: shop.id, categoryId: category.id, name: def.name, price: def.price, stock: def.stock, isActive: true, detail: 'per item', stockUnit: 'pcs', minStock: 5, etalaseStatus: ProductEtalaseStatus.aktif } });
  }

  // --- Legacy owner data for owner.aktif1 (real data in DB, UI reads via API) ---
  const legacyOwner = await prisma.user.findUnique({ where: { email: 'owner.aktif1@ratis.id' } });
  const legacyShop = legacyOwner ? await prisma.shop.findUnique({ where: { ownerId: legacyOwner.id } }) : null;
  if (legacyOwner && legacyShop) {
    // Kategori lama digabung: kue/pastry -> Makanan, hampers (kerajinan tangan) -> Kerajinan.
    const legacyCategoryMap: Record<string, string> = {
      'kue-basah-tradisional': 'makanan',
      'pastry-roti': 'makanan',
      'hampers-paket': 'kerajinan',
    };

    for (const p of legacy.products || []) {
      const legacySlug = slugify(p.category || 'makanan');
      const catSlug = legacyCategoryMap[legacySlug] ?? legacySlug;
      const cat = categories[catSlug] || categories['makanan'];
      const existing = await prisma.product.findFirst({ where: { shopId: legacyShop.id, name: p.name } });
      const data: any = {
        categoryId: cat.id, name: p.name, sku: p.sku || null, description: p.description || null, price: Number(p.price || 0),
        detail: p.detail || 'per item', stock: Number(p.stock || 0), stockUnit: p.stockUnit || 'pcs', minStock: Number(p.minStock || 0),
        sold: Number(p.sold || 0), etalaseStatus: mapEtalase(p.etalase), isActive: p.etalase !== 'nonaktif', favorite: !!p.favorite, seasonal: !!p.seasonal,
      };
      if (existing) await prisma.product.update({ where: { id: existing.id }, data });
      else await prisma.product.create({ data: { shopId: legacyShop.id, ...data } });
    }

    for (const s of legacy.staff || []) {
      const email = String(s.email || '').toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email } });
      const data: any = {
        name: s.name, role: UserRole.STAFF, isActive: s.status !== 'Nonaktif', passwordHash: defaultHash,
        phone: s.phone || null, avatarColor: s.avatarColor || null, staffRole: s.role || null,
        staffLastActiveDevice: s.lastActiveDevice || null,
      };
      if (existing) await prisma.user.update({ where: { email }, data: { ...data, staffShop: { connect: { id: legacyShop.id } } } });
      else await prisma.user.create({ data: { email, ...data, staffShop: { connect: { id: legacyShop.id } } } });
    }
    await prisma.financeTransaction.deleteMany({
      where: { shopId: legacyShop.id, type: FinanceTransactionType.income, reference: { startsWith: '#' } },
    });
    for (const f of legacy.finance || []) {
      if (f.type === 'income') continue;
      const ref = String(f.reference || `#LEG-${f.id}`);
      const existing = await prisma.financeTransaction.findFirst({ where: { shopId: legacyShop.id, reference: ref } });
      const data: any = {
        shopId: legacyShop.id, type: mapFinanceType(f.type), source: mapFinanceSource(f.source), reference: ref,
        title: f.title || 'Transaksi', detail: f.detail || null, vendor: f.vendor || null, invoiceNumber: f.invoiceNumber || null,
        amount: Number(f.amount || 0), categoryId: f.categoryId || null, paymentMethod: mapFinanceMethod(f.paymentMethodId || f.paymentMethod),
        paymentLabel: f.paymentMethod || null, date: f.date ? new Date(f.date) : new Date(), timeLabel: f.time || null, attachmentUrl: f.attachmentUrl || null, createdById: legacyOwner.id,
      };
      if (existing) await prisma.financeTransaction.update({ where: { id: existing.id }, data });
      else await prisma.financeTransaction.create({ data });
    }
  }
  // Existing non-legacy order seed for other shops
  const oldOrders = await prisma.order.findMany({ where: { code: { startsWith: 'ORD-' } }, select: { id: true } });
  if (oldOrders.length > 0) {
    const oldIds = oldOrders.map((order) => order.id);
    await prisma.orderItem.deleteMany({ where: { orderId: { in: oldIds } } });
    await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: oldIds } } });
    await prisma.order.deleteMany({ where: { id: { in: oldIds } } });
  }

  // --- Demo data sesuai PRD bagian 14: riwayat stok, keuangan, dan notifikasi ---
  const demoShops = await prisma.shop.findMany({
    where: { slug: { in: ownerDefs.map((def) => def.slug) } },
    select: { id: true, slug: true, ownerId: true },
  });
  const demoShopIds = demoShops.map((shop) => shop.id);
  const demoOrders = await prisma.order.findMany({
    where: { shopId: { in: demoShopIds } },
    include: { items: true },
    orderBy: { createdAt: 'asc' },
  });
  const demoProducts = await prisma.product.findMany({
    where: { shopId: { in: demoShopIds } },
    select: { id: true, shopId: true, name: true, stock: true, createdAt: true },
  });
  const targetStock = new Map(demoProducts.map((product) => [product.id, product.stock]));
  const setDemoStock = (shopSlug: string, name: string, stock: number) => {
    const shop = demoShops.find((item) => item.slug === shopSlug);
    const product = demoProducts.find((item) => item.shopId === shop?.id && item.name === name);
    if (product) targetStock.set(product.id, stock);
  };
  setDemoStock('kopi-nusantara-lestari', 'Cold Brew Botol 250ml', 3);
  setDemoStock('kopi-nusantara-lestari', 'Kopi Robusta Lampung 200g', 0);
  setDemoStock('warung-bu-sari', 'Nasi Kotak Rendang', 2);

  type DemoMove = { at: Date; type: StockMovementType; delta: number; reason: string; orderId?: string; note?: string };
  await prisma.stockMovement.deleteMany({ where: { shopId: { in: demoShopIds } } });
  let createdMovements = 0;
  for (const product of demoProducts) {
    const target = targetStock.get(product.id) ?? product.stock;
    const moves: DemoMove[] = [];
    for (const order of demoOrders) {
      if (order.shopId !== product.shopId) continue;
      const item = order.items.find((entry) => entry.productId === product.id);
      if (!item) continue;
      moves.push(order.status === OrderStatus.dibatalkan
        ? { at: addMinutes(order.createdAt, 40), type: StockMovementType.IN, delta: item.quantity, reason: `Pembatalan ${order.code}`, orderId: order.id }
        : { at: addMinutes(order.createdAt, 10), type: StockMovementType.OUT, delta: -item.quantity, reason: `Penjualan ${order.code}`, orderId: order.id });
    }
    if (product.name === 'Pastel Tutup Panggang Jumbo') {
      moves.push({ at: daysAgo(2, 9, 30), type: StockMovementType.ADJUST, delta: 18, reason: 'Penyesuaian stok setelah belanja bahan', note: 'Penerimaan bahan dari supplier' });
    }
    moves.sort((a, b) => a.at.getTime() - b.at.getTime());
    const net = moves.reduce((sum, move) => sum + move.delta, 0);
    let cumulative = 0;
    let minInitial = 0;
    for (const move of moves) {
      cumulative += move.delta;
      if (-cumulative > minInitial) minInitial = -cumulative;
    }
    const initial = Math.max(0, target - net, minInitial);
    const finalAdjust = target - (initial + net);
    if (finalAdjust !== 0) {
      const lastAt = moves.length ? moves[moves.length - 1].at : daysAgo(1);
      moves.push({ at: addMinutes(lastAt, 1), type: StockMovementType.ADJUST, delta: finalAdjust, reason: 'Penyesuaian stok demo', note: 'Menyesuaikan stok akhir ke jumlah aktual' });
    }
    const firstAt = moves.length
      ? new Date(Math.min(product.createdAt.getTime(), ...moves.map((move) => move.at.getTime())))
      : product.createdAt;
    const timeline: DemoMove[] = [
      { at: addMinutes(firstAt, -60), type: StockMovementType.IN, delta: initial, reason: 'Stok awal' },
      ...moves,
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    let running = 0;
    const rows = timeline.map((move) => {
      const stockBefore = running;
      const stockAfter = running + move.delta;
      running = stockAfter;
      return {
        shopId: product.shopId, productId: product.id, orderId: move.orderId ?? null,
        type: move.type, delta: move.delta, stockBefore, stockAfter,
        reason: move.reason, note: move.note ?? null,
        actorId: demoShops.find((shop) => shop.id === product.shopId)?.ownerId ?? null,
        createdAt: move.at,
      };
    });
    await prisma.stockMovement.createMany({ data: rows });
    createdMovements += rows.length;
    if (product.stock !== target) await prisma.product.update({ where: { id: product.id }, data: { stock: target } });
  }

  let createdIncome = 0;
  for (const order of demoOrders) {
    const completedAt = order.status === OrderStatus.selesai ? addMinutes(order.createdAt, 120) : null;
    const cancelledAt = order.status === OrderStatus.dibatalkan ? addMinutes(order.createdAt, 20) : null;
    if (completedAt || cancelledAt) {
      await prisma.order.update({ where: { id: order.id }, data: { ...(completedAt ? { completedAt } : {}), ...(cancelledAt ? { cancelledAt } : {}) } });
    }
    if (!completedAt) continue;
    const reference = `INV-${order.code.replace(/^#/, '')}`;
    const data = {
      shopId: order.shopId, type: FinanceTransactionType.income, source: FinanceTransactionSource.otomatis,
      reference, title: `Penjualan ${order.code}`, detail: `Pesanan selesai dari ${order.customerName}`,
      amount: order.total, categoryId: null, paymentMethod: FinancePaymentMethod.transfer,
      paymentLabel: order.paymentMethod, date: completedAt,
      createdById: demoShops.find((shop) => shop.id === order.shopId)?.ownerId ?? null,
    };
    const existing = await prisma.financeTransaction.findUnique({ where: { shopId_reference: { shopId: order.shopId, reference } } });
    if (existing) await prisma.financeTransaction.update({ where: { id: existing.id }, data });
    else await prisma.financeTransaction.create({ data });
    createdIncome += 1;
  }

  const demoExpenses = [
    { slug: 'kopi-nusantara-lestari', title: 'Pembelian biji kopi Gayo 10 kg', vendor: 'Koperasi Petani Gayo', amount: 1850000, categoryId: 'bahan-baku', days: 2 },
    { slug: 'kopi-nusantara-lestari', title: 'Botol kaca cold brew 250 ml', vendor: 'CV Mitra Kemasan', amount: 640000, categoryId: 'kemasan', days: 5 },
    { slug: 'kopi-nusantara-lestari', title: 'Listrik dan air usaha', vendor: 'PLN / PDAM', amount: 350000, categoryId: 'operasional', days: 8 },
    { slug: 'batik-sekar-wangi', title: 'Pembelian kain katun primissima', vendor: 'CV Sutra Indah', amount: 2400000, categoryId: 'bahan-baku', days: 3 },
    { slug: 'batik-sekar-wangi', title: 'Pewarna batik dan lilin malam', vendor: 'Toko Ngrumput', amount: 475000, categoryId: 'bahan-baku', days: 7 },
    { slug: 'batik-sekar-wangi', title: 'Kemasan kain dan kartu ucapan', vendor: 'CV Mitra Kemasan', amount: 280000, categoryId: 'kemasan', days: 11 },
    { slug: 'keripik-tempe-mbok-nem', title: 'Tempe dan pisang bahan baku', vendor: 'Pasar Tradisional Malang', amount: 720000, categoryId: 'bahan-baku', days: 1 },
    { slug: 'keripik-tempe-mbok-nem', title: 'Minyak goreng 20 liter', vendor: 'Toko Sembako Jaya', amount: 560000, categoryId: 'bahan-baku', days: 6 },
    { slug: 'keripik-tempe-mbok-nem', title: 'Plastik kemasan dan label', vendor: 'CV Mitra Kemasan', amount: 310000, categoryId: 'kemasan', days: 10 },
  ];
  for (const [index, expense] of demoExpenses.entries()) {
    const shop = demoShops.find((item) => item.slug === expense.slug);
    if (!shop) continue;
    const reference = `EXP-DEMO-${String(index + 1).padStart(3, '0')}`;
    const data = {
      shopId: shop.id, type: FinanceTransactionType.expense, source: FinanceTransactionSource.manual,
      reference, title: expense.title, detail: 'Pengeluaran operasional toko', vendor: expense.vendor,
      amount: expense.amount, categoryId: expense.categoryId, paymentMethod: FinancePaymentMethod.kas,
      paymentLabel: 'Kas toko', date: daysAgo(expense.days, 10, 15), timeLabel: '10:15 WIB',
      createdById: shop.ownerId,
    };
    const existing = await prisma.financeTransaction.findUnique({ where: { shopId_reference: { shopId: shop.id, reference } } });
    if (existing) await prisma.financeTransaction.update({ where: { id: existing.id }, data });
    else await prisma.financeTransaction.create({ data });
  }

  const demoShop = demoShops.find((shop) => shop.slug === 'kopi-nusantara-lestari');
  let notes: any[] = [];
  if (demoShop) {
    const recipients = await prisma.user.findMany({
      where: { OR: [{ id: demoShop.ownerId }, { staffShopId: demoShop.id, isActive: true }] },
      select: { id: true, email: true },
      orderBy: { email: 'asc' },
    });
    const demoStaff = recipients.find((user) => user.email === 'staff1@ratis.id');
    const orderedRecipients = [
      ...(demoStaff ? [demoStaff] : []),
      ...recipients.filter((user) => user.id !== demoStaff?.id),
    ];
    await prisma.notification.deleteMany({ where: { shopId: demoShop.id, userId: { in: recipients.map((user) => user.id) } } });
    const recentOrders = demoOrders.filter((order) => order.shopId === demoShop.id && order.status !== OrderStatus.dibatalkan).slice(-4);
    const lowStock = demoProducts.filter((product) => product.shopId === demoShop.id && (targetStock.get(product.id) ?? product.stock) <= 5).slice(0, 2);
    const cancelledOrder = demoOrders.find((order) => order.shopId === demoShop.id && order.status === OrderStatus.dibatalkan);
    notes = [
      ...recentOrders.map((order, index) => ({
        userId: orderedRecipients.length ? orderedRecipients[index % orderedRecipients.length].id : demoShop.ownerId,
        type: NotificationType.order_new,
        title: 'Pesanan baru masuk',
        message: `${order.code} dari ${order.customerName} menunggu diproses.`,
        data: { orderId: order.id, orderCode: order.code, source: 'seed' },
        isRead: index > 2,
      })),
      ...lowStock.map((product, index) => ({
        userId: demoShop.ownerId,
        type: NotificationType.low_stock,
        title: 'Stok menipis',
        message: `${product.name} tersisa ${targetStock.get(product.id) ?? product.stock} ${product.name.includes('Cold Brew') ? 'botol' : 'pcs'}.`,
        data: { productId: product.id, source: 'seed' },
        isRead: index === 1,
      })),
      { userId: demoShop.ownerId, type: NotificationType.shop_approved, title: 'Toko disetujui', message: 'Toko telah aktif dan storefront siap tayang.', data: { shopId: demoShop.id, source: 'seed' }, isRead: true },
      ...(cancelledOrder ? [{ userId: demoShop.ownerId, type: NotificationType.order_cancelled, title: 'Pesanan dibatalkan', message: `${cancelledOrder.code} dibatalkan oleh pelanggan.`, data: { orderId: cancelledOrder.id, orderCode: cancelledOrder.code, source: 'seed' }, isRead: false }] : []),
    ];
    for (const [index, note] of notes.slice(0, 8).entries()) {
      await prisma.notification.create({ data: {
        userId: note.userId, shopId: demoShop.id, type: note.type,
        title: note.title, message: note.message, data: note.data as any, isRead: note.isRead,
        createdAt: daysAgo(index % 7, 8 + index, (index * 11) % 60),
      } });
    }
  }

  // Notifikasi pelanggan demo (PRD P10 & bagian 14)
  const customerNotificationTypes = [
    NotificationType.order_created,
    NotificationType.order_processed,
    NotificationType.order_completed,
    NotificationType.order_cancelled,
  ];
  const customerOrders = await prisma.order.findMany({
    where: { customerId: { not: null } },
    select: { id: true, code: true, shopId: true, customerId: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const demoCustomerIds = [...new Set(customerOrders.map((order) => order.customerId).filter((id): id is string => Boolean(id)))];
  if (demoCustomerIds.length > 0) {
    await prisma.notification.deleteMany({ where: { userId: { in: demoCustomerIds }, type: { in: customerNotificationTypes } } });
    const perCustomer = new Map<string, typeof customerOrders>();
    for (const order of customerOrders) {
      if (!order.customerId) continue;
      const list = perCustomer.get(order.customerId) ?? [];
      if (list.length < 4) list.push(order);
      perCustomer.set(order.customerId, list);
    }
    const customerNoteMeta = {
      [OrderStatus.pending]: { type: NotificationType.order_created, title: 'Pesanan berhasil dibuat' },
      [OrderStatus.diproses]: { type: NotificationType.order_processed, title: 'Pesanan sedang diproses' },
      [OrderStatus.selesai]: { type: NotificationType.order_completed, title: 'Pesanan selesai' },
      [OrderStatus.dibatalkan]: { type: NotificationType.order_cancelled, title: 'Pesanan dibatalkan' },
    } as const;
    for (const [userId, orders] of perCustomer) {
      for (const [index, order] of orders.entries()) {
        const meta = customerNoteMeta[order.status];
        const message =
          order.status === OrderStatus.pending
            ? `Pesanan ${order.code} menunggu diproses toko.`
            : order.status === OrderStatus.diproses
              ? `Pesanan ${order.code} sedang diproses oleh toko.`
              : order.status === OrderStatus.selesai
                ? `Pesanan ${order.code} telah selesai.`
                : `Pesanan ${order.code} telah dibatalkan.`;
        await prisma.notification.create({ data: {
          userId, shopId: order.shopId, type: meta.type, title: meta.title, message,
          data: { orderId: order.id, orderCode: order.code, source: 'seed' },
          isRead: index % 2 === 1,
          createdAt: addMinutes(order.createdAt, 5),
        } });
      }
    }
  }

  // Chat pelanggan–pemilik demo (P17): percakapan, notifikasi chat, dan log moderasi.
  const chatCustomer = await prisma.user.findUnique({
    where: { email: 'cust1@ratis.id' },
    select: { id: true, name: true },
  });
  const chatShop = shops['kopi-nusantara-lestari']?.shop ?? demoShop;
  if (chatShop && chatCustomer) {
    const conversation = await prisma.conversation.upsert({
      where: { shopId_customerId: { shopId: chatShop.id, customerId: chatCustomer.id } },
      update: {},
      create: {
        shopId: chatShop.id,
        customerId: chatCustomer.id,
        customerLastReadAt: daysAgo(0, 9, 0),
        lastMessageAt: daysAgo(0, 9, 0),
      },
      select: { id: true },
    });
    const existingChatMessages = await prisma.chatMessage.count({
      where: { conversationId: conversation.id },
    });
    if (existingChatMessages === 0) {
      await prisma.chatMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: chatCustomer.id,
          body: 'Halo, apakah Kopi Arabika Gayo masih ready untuk besok pagi?',
          createdAt: daysAgo(0, 9, 0),
        },
      });
    }
    const existingModerationLogs = await prisma.chatModerationLog.count({
      where: { conversationId: conversation.id },
    });
    if (existingModerationLogs === 0) {
      await prisma.chatModerationLog.createMany({
        data: [
          {
            conversationId: conversation.id,
            senderId: chatCustomer.id,
            type: 'contact',
            body: 'Hubungi 0812-3456-7890 ya kak',
            excerpt: 'Hubungi 08**********90 ya kak',
            createdAt: daysAgo(1, 10, 5),
          },
          {
            conversationId: conversation.id,
            senderId: chatCustomer.id,
            type: 'abuse',
            body: 'Dasar anjing pelayanannya lama',
            excerpt: 'Dasar ****** pelayanannya lama',
            createdAt: daysAgo(2, 15, 30),
          },
        ],
      });
    }
    const existingChatNote = await prisma.notification.count({
      where: { userId: chatCustomer.id, type: NotificationType.chat_message },
    });
    if (existingChatNote === 0) {
      await prisma.notification.create({
        data: {
          userId: chatCustomer.id,
          shopId: chatShop.id,
          type: NotificationType.chat_message,
          title: `Pesan baru dari ${chatShop.name}`,
          message: `Pemilik ${chatShop.name} mengirim pesan baru.`,
          data: { conversationId: conversation.id, shopId: chatShop.id, kind: 'chat' },
          createdAt: daysAgo(0, 9, 5),
        },
      });
    }
  }

  const now = new Date();
  for (const category of Object.values(categories)) {
    const existingLog = await prisma.adminLog.count({ where: { targetType: 'CATEGORY', targetId: category.id } });
    if (existingLog === 0) await prisma.adminLog.create({ data: { adminId: admin.id, action: AdminAction.CREATE_CATEGORY, targetType: 'CATEGORY', targetId: category.id, createdAt: category.createdAt } });
  }
  for (const def of ownerDefs) {
    const shop = shops[def.slug]?.shop; if (!shop) continue;
    const existingLog = await prisma.adminLog.count({ where: { targetType: 'SHOP', targetId: shop.id } }); if (existingLog > 0) continue;
    const logs: any[] = [];
    if (def.status === ShopStatus.aktif) logs.push({ action: AdminAction.APPROVE_SHOP, reason: null, createdAt: addMinutes(def.createdAt, 60 * 24) });
    else if (def.status === ShopStatus.ditolak) logs.push({ action: AdminAction.REJECT_SHOP, reason: def.statusReason, createdAt: addMinutes(def.createdAt, 60 * 24) });
    else if (def.status === ShopStatus.nonaktif) logs.push({ action: AdminAction.APPROVE_SHOP, reason: null, createdAt: addMinutes(def.createdAt, 60 * 24) }, { action: AdminAction.DEACTIVATE_SHOP, reason: def.statusReason, createdAt: addMinutes(def.createdAt, 60 * 24 * 10) });
    if (logs.length > 0) await prisma.adminLog.createMany({ data: logs.map((log) => ({ adminId: admin.id, targetType: 'SHOP', targetId: shop.id, ...log })) });
  }
  const loginLog = await prisma.adminLog.count({ where: { action: AdminAction.LOGIN } });
  if (loginLog === 0) await prisma.adminLog.create({ data: { adminId: admin.id, action: AdminAction.LOGIN, targetType: 'USER', targetId: admin.id, createdAt: addMinutes(now, -45) } });

  console.log('Seed selesai:', { admin: adminEmail, legacyOwner: legacyOwner?.email, legacyProducts: legacy.products?.length || 0, legacyOrders: legacy.orders?.length || 0, legacyFinance: legacy.finance?.length || 0, legacyStaff: legacy.staff?.length || 0, stockMovements: createdMovements, incomeOtomatis: createdIncome, pengeluaranDemo: demoExpenses.length, notifications: notes.length });
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(async () => { await prisma.$disconnect(); });
