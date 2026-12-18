import { createHash } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { OwnerService } from './owner.service';

describe('OwnerService foto produk Cloudinary', () => {
  const env: Record<string, string> = {
    CLOUDINARY_CLOUD_NAME: 'demo-cloud',
    CLOUDINARY_API_KEY: '123456789012345',
    CLOUDINARY_API_SECRET: 'test-secret',
  };
  const config = { get: (key: string) => env[key] } as any;
  const service = new OwnerService(
    {} as any,
    {} as any,
    {} as any,
    config,
    {} as any,
  );

  it('menandatangani upload foto produk ke folder ratis/products', () => {
    const sign = service.signProductPhotoUpload();
    expect(sign.folder).toBe('ratis/products');
    expect(sign.cloudName).toBe('demo-cloud');
    const expected = createHash('sha1')
      .update(
        `folder=ratis/products&timestamp=${sign.timestamp}test-secret`,
      )
      .digest('hex');
    expect(sign.signature).toBe(expected);
  });

  it('membersihkan galeri: trim, buang kosong, batasi 4 foto tambahan', () => {
    const cleaned = (service as any).sanitizeProductImages(
      '  https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/a.jpg  ',
      [
        ' https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/b.jpg ',
        '',
        '   ',
        'https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/c.jpg',
        'https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/d.jpg',
        'https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/e.jpg',
        'https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/products/f.jpg',
      ],
    );
    expect(cleaned.imageUrl).toContain('/a.jpg');
    expect(cleaned.images).toHaveLength(4);
    expect(cleaned.images[0]).toContain('/b.jpg');
  });

  it('mengkategorikan mutasi: penjualan dari pesanan, restock masuk, sisanya penyesuaian', () => {
    const kind = (m: any) => (service as any).stockMovementKind(m);
    // Stok keluar karena pesanan -> penjualan
    expect(kind({ orderId: 'o1', delta: -2, type: 'OUT' })).toBe('penjualan');
    // Stok kembali dari pesanan batal -> penyesuaian (bukan restock baru)
    expect(kind({ orderId: 'o1', delta: 2, type: 'IN' })).toBe('penyesuaian');
    // Stok awal / restock manual -> restock
    expect(kind({ orderId: null, delta: 50, type: 'IN' })).toBe('restock');
    // Koreksi manual keluar & penyesuaian staf -> penyesuaian
    expect(kind({ orderId: null, delta: -1, type: 'OUT' })).toBe('penyesuaian');
    expect(kind({ orderId: null, delta: 3, type: 'ADJUST' })).toBe('penyesuaian');
    expect(kind({ orderId: null, delta: -3, type: 'ADJUST' })).toBe('penyesuaian');
  });

  it('memetakan role aktor mutasi ke label pemilik/staf/pelanggan/sistem', () => {
    const role = (r: any) => (service as any).stockActorRole(r);
    expect(role('OWNER')).toBe('Pemilik');
    expect(role('STAFF')).toBe('Staf / Kasir');
    expect(role('CUSTOMER')).toBe('Pelanggan');
    expect(role(null)).toBe('Sistem');
    expect(role(undefined)).toBe('Sistem');
  });

  it('menolak URL Cloudinary dari cloud lain', () => {
    expect(() =>
      (service as any).sanitizeProductImages(
        'https://res.cloudinary.com/cloud-lain/image/upload/v1/x.jpg',
        [],
      ),
    ).toThrow(BadRequestException);
  });
});
