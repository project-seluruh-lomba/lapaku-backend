import { PrismaClient } from '@prisma/client';

const API = 'http://localhost:3000/api';
const prisma = new PrismaClient();

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function unwrap(json) {
  return json && typeof json === 'object' && 'data' in json ? json.data : json;
}

let createdReviewId = null;
let createdProductId = null;

try {
  // Login pelanggan seed
  const login1 = await call('POST', '/auth/customer/login', {
    body: { email: 'cust1@ratis.id', password: 'Password123!' },
  });
  console.log('login cust1:', login1.status);
  const token1 = unwrap(login1.json)?.accessToken;
  if (!token1) throw new Error(`login gagal: ${JSON.stringify(login1.json)}`);

  const login2 = await call('POST', '/auth/customer/login', {
    body: { email: 'cust2@ratis.id', password: 'Password123!' },
  });
  const token2 = unwrap(login2.json)?.accessToken;
  console.log('login cust2:', login2.status, token2 ? 'token ok' : 'NO TOKEN');

  // Cari pesanan selesai milik cust1
  const ordersRes = await call('GET', '/orders/me?status=selesai&limit=20', { token: token1 });
  const orders = unwrap(ordersRes.json)?.data ?? [];
  console.log('orders selesai cust1:', orders.length);
  const order = orders.find((o) => o.items?.some((i) => i.productId));
  if (!order) throw new Error('Tidak ada pesanan selesai dengan item di seed');
  const item = order.items.find((i) => i.productId);
  console.log('order dipakai:', order.id, 'status', order.status, 'fulfillment', order.fulfillment, 'product', item.productId, item.name);

  // 1) Reorder
  const reorder = await call('POST', `/orders/me/${order.id}/reorder`, { token: token1 });
  const reorderData = unwrap(reorder.json);
  console.log('REORDER status:', reorder.status, 'items:', reorderData?.items?.length, 'skipped:', reorderData?.skipped?.length);
  if (reorder.status !== 201 && reorder.status !== 200) console.log('reorder body:', JSON.stringify(reorder.json).slice(0, 400));

  // 2) Buat ulasan
  const review = await call('POST', '/reviews', {
    token: token1,
    body: { orderId: order.id, productId: item.productId, rating: 5, comment: 'Smoke test ulasan (akan dihapus)' },
  });
  console.log('CREATE REVIEW status:', review.status, JSON.stringify(unwrap(review.json)).slice(0, 300));
  createdReviewId = unwrap(review.json)?.id ?? null;
  createdProductId = item.productId;

  // 3) Duplikat harus 409
  const dup = await call('POST', '/reviews', {
    token: token1,
    body: { orderId: order.id, productId: item.productId, rating: 4, comment: 'duplikat' },
  });
  console.log('CREATE REVIEW duplikat status:', dup.status, '(harap 409)');

  // 4) Daftar publik + meta
  const slug = order.shop?.slug;
  const list = await call('GET', `/public/shops/${slug}/products/${item.productId}/reviews`);
  const listData = unwrap(list.json);
  // envelope: {data, meta} dipertahankan interceptor bila ada meta di body server
  const meta = list.json?.meta;
  console.log('LIST REVIEWS status:', list.status, 'jumlah(data):', Array.isArray(listData) ? listData.length : JSON.stringify(list.json).slice(0, 200), 'meta:', JSON.stringify(meta));

  // 5) Laporan oleh cust2
  if (createdReviewId && token2) {
    const report = await call('POST', `/reviews/${createdReviewId}/report`, {
      token: token2,
      body: { reason: 'smoke test report' },
    });
    console.log('REPORT status:', report.status, JSON.stringify(unwrap(report.json)).slice(0, 200));
  }

  // 6) OTP HP: verify tanpa request -> 400; request format buruk -> 400
  const verifyNoChallenge = await call('POST', '/auth/me/phone/verify-otp', {
    token: token1,
    body: { phone: '+6281234567890', code: '123456' },
  });
  console.log('VERIFY OTP tanpa challenge status:', verifyNoChallenge.status, JSON.stringify(verifyNoChallenge.json).slice(0, 250));
  const badRequest = await call('POST', '/auth/me/phone/request-otp', {
    token: token1,
    body: { phone: 'abc' },
  });
  console.log('REQUEST OTP format buruk status:', badRequest.status, '(harap 400)');

  // 7) Pencarian produk berdasarkan deskripsi (No.9) — ambil kata dari deskripsi produk pertama
  const search = await call('GET', '/public/products?q=kopi&limit=3');
  const searchData = unwrap(search.json)?.data ?? [];
  console.log('SEARCH q=kopi status:', search.status, 'hasil:', searchData.map((p) => p.name).join(' | ') || '(kosong)');
} finally {
  // Cleanup: hapus ulasan smoke + hitung ulang rating produk
  if (createdReviewId) {
    await prisma.productReview.deleteMany({ where: { id: createdReviewId } });
    if (createdProductId) {
      const agg = await prisma.productReview.aggregate({
        where: { productId: createdProductId, status: 'aktif' },
        _avg: { rating: true },
        _count: { _all: true },
      });
      await prisma.product.update({
        where: { id: createdProductId },
        data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all },
      });
    }
    console.log('CLEANUP ulasan smoke dihapus, rating produk dihitung ulang.');
  }
  await prisma.$disconnect();
}
