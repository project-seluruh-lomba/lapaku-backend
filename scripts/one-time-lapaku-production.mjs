// Script sekali pakai (dijalankan dari vercel-build.sh saat build production):
// 1) Ganti email pemilik Kopi Nusantara Lestari ke domain lapaku.id.
// 2) Salin dua pesanan selesai pelanggan Tristan dari pengujian lokal ke
//    database production beserta pembayaran & pemasukan otomatisnya.
// Idempoten: aman dijalankan ulang (email baru dilewati, pesanan yang sudah
// ada berdasarkan kode dilewati). Script ini dihapus setelah dijalankan.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const OLD_OWNER_EMAIL = 'owner.aktif1@ratis.id';
const NEW_OWNER_EMAIL = 'owner.kopinusantaralestari@lapaku.id';
const SHOP_SLUG = 'kopi-nusantara-lestari';
const CUSTOMER_NAME = 'Tristan Tristan Hanif Nadindra';
const CUSTOMER_EMAIL = 'tristanhanif1769@gmail.com';

const ORDERS = [
  {
    code: 'RTS-20261217-6MX2',
    productName: 'Tumpeng Mini Nasi Kuning',
    quantity: 2,
    unitPrice: 150000,
    total: 300000,
    channel: 'qris',
    financeMethod: 'qris',
    paymentLabel: 'Online · QRIS',
    createdAt: '2026-12-17T07:51:44.102Z',
    paidAt: '2026-12-17T07:52:44.772Z',
    completedAt: '2026-12-17T07:59:22.148Z',
  },
  {
    code: 'RTS-20261217-TP7Q',
    productName: 'Lapis Surabaya Kenari',
    quantity: 2,
    unitPrice: 95000,
    total: 190000,
    channel: 'bank_transfer',
    financeMethod: 'transfer',
    paymentLabel: 'Online · Bank Transfer',
    createdAt: '2026-12-17T08:08:45.210Z',
    paidAt: '2026-12-17T08:09:37.073Z',
    completedAt: '2026-12-17T09:12:23.160Z',
  },
];

await prisma.$transaction(async (tx) => {
  const shop = await tx.shop.findUnique({
    where: { slug: SHOP_SLUG },
    select: { id: true, name: true, ownerId: true },
  });
  if (!shop) throw new Error(`Toko ${SHOP_SLUG} tidak ditemukan`);

  // --- 1) Ganti email pemilik toko ---
  let owner = await tx.user.findUnique({ where: { email: NEW_OWNER_EMAIL } });
  const oldOwner = await tx.user.findUnique({ where: { email: OLD_OWNER_EMAIL } });
  if (!owner && oldOwner) {
    owner = await tx.user.update({
      where: { id: oldOwner.id },
      data: { email: NEW_OWNER_EMAIL, role: 'OWNER', isActive: true },
    });
    console.log(`Email pemilik diganti: ${OLD_OWNER_EMAIL} -> ${NEW_OWNER_EMAIL}`);
  } else if (owner && oldOwner && owner.id !== oldOwner.id) {
    await tx.shop.update({ where: { id: shop.id }, data: { ownerId: owner.id } });
    try {
      await tx.user.delete({ where: { id: oldOwner.id } });
    } catch {
      console.log('Akun pemilik lama tidak bisa dihapus (masih ada relasi), dilewati.');
    }
    console.log('Email pemilik baru sudah ada; toko diarahkan ke akun tersebut.');
  }
  if (!owner) throw new Error('Akun pemilik Kopi Nusantara Lestari tidak ditemukan');
  if (owner.id !== shop.ownerId) {
    await tx.shop.update({ where: { id: shop.id }, data: { ownerId: owner.id } });
  }

  // --- 2) Akun pelanggan (untuk riwayat pesanan) ---
  const passwordHash = await bcrypt.hash('Password123!', 10);
  const customer = await tx.user.upsert({
    where: { email: CUSTOMER_EMAIL },
    create: {
      name: CUSTOMER_NAME,
      email: CUSTOMER_EMAIL,
      passwordHash,
      role: 'CUSTOMER',
      isActive: true,
    },
    update: { name: CUSTOMER_NAME, role: 'CUSTOMER', isActive: true },
  });

  // --- 3) Salin pesanan selesai + pembayaran + pemasukan ---
  for (const spec of ORDERS) {
    const existing = await tx.order.findUnique({ where: { code: spec.code } });
    if (existing) {
      console.log(`Pesanan ${spec.code} sudah ada, dilewati.`);
      continue;
    }
    const product = await tx.product.findFirst({
      where: { shopId: shop.id, name: spec.productName },
      select: { id: true },
    });

    await tx.order.create({
      data: {
        code: spec.code,
        shopId: shop.id,
        customerId: customer.id,
        customerName: CUSTOMER_NAME,
        customerPhone: null,
        fulfillment: 'ambil',
        address: null,
        note: null,
        paymentMethod: 'Online',
        paymentStatus: 'dibayar',
        total: spec.total,
        status: 'selesai',
        source: 'storefront',
        createdAt: new Date(spec.createdAt),
        completedAt: new Date(spec.completedAt),
        updatedAt: new Date(spec.completedAt),
        items: {
          create: [{
            productId: product?.id ?? null,
            productName: spec.productName,
            quantity: spec.quantity,
            unitPrice: spec.unitPrice,
          }],
        },
        statusHistories: {
          create: [
            {
              fromStatus: null,
              toStatus: 'pending',
              note: 'Pesanan dibuat oleh pelanggan.',
              changedById: customer.id,
              createdAt: new Date(spec.createdAt),
            },
            {
              fromStatus: 'pending',
              toStatus: 'diproses',
              note: 'Pesanan dikonfirmasi dan mulai diproses oleh toko.',
              changedById: owner.id,
              createdAt: new Date(spec.paidAt),
            },
            {
              fromStatus: 'diproses',
              toStatus: 'selesai',
              note: 'Pesanan selesai dan diterima pelanggan.',
              changedById: owner.id,
              createdAt: new Date(spec.completedAt),
            },
          ],
        },
        payments: {
          create: {
            orderCode: spec.code,
            gateway: 'midtrans',
            method: spec.channel,
            amount: spec.total,
            status: 'dibayar',
            rawStatus: 'settlement',
            paidAt: new Date(spec.paidAt),
          },
        },
      },
    });

    if (product) {
      await tx.product.update({
        where: { id: product.id },
        data: { stock: { decrement: spec.quantity }, sold: { increment: spec.quantity } },
      });
    }

    const reference = `ORD-${spec.code}`;
    const existingFinance = await tx.financeTransaction.findFirst({
      where: { shopId: shop.id, reference },
    });
    if (!existingFinance) {
      const completedAt = new Date(spec.completedAt);
      await tx.financeTransaction.create({
        data: {
          shopId: shop.id,
          type: 'income',
          source: 'otomatis',
          reference,
          title: `Pesanan Selesai - ${CUSTOMER_NAME}`,
          detail: spec.code,
          amount: spec.total,
          categoryId: null,
          paymentMethod: spec.financeMethod,
          paymentLabel: spec.paymentLabel,
          date: completedAt,
          timeLabel:
            completedAt.toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Asia/Jakarta',
            }) + ' WIB',
          createdById: owner.id,
        },
      });
    }
    console.log(`Pesanan ${spec.code} disalin beserta pemasukan ${spec.paymentLabel}.`);
  }
}, { timeout: 180000, maxWait: 60000 });

console.log('Script sekali pakai selesai.');
await prisma.$disconnect();
