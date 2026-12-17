/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { MidtransService } from './midtrans.service';

const ENV = {
  MIDTRANS_SERVER_KEY: 'SB-Mid-server-testkey',
  MIDTRANS_CLIENT_KEY: 'SB-Mid-client-testkey',
  MIDTRANS_IS_PRODUCTION: 'false',
};

function serviceWith(env: Record<string, string>) {
  return new MidtransService({ get: (key: string) => env[key] } as any);
}

describe('MidtransService (sandbox)', () => {
  const originalFetch = global.fetch;
  const dto: any = {
    orderId: 'LPK-TEST123',
    items: [
      { id: 'p1', name: 'Kopi', price: 10000, quantity: 2 },
      { id: 'p2', name: 'Gula', price: 5000, quantity: 1 },
    ],
    customer: { firstName: 'Budi', email: 'budi@example.com', phone: '+628123456789' },
    enabledPayments: ['qris'],
  };

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('terkonfigurasi bila server & client key terisi', () => {
    expect(serviceWith(ENV).isConfigured()).toBe(true);
    expect(serviceWith({}).isConfigured()).toBe(false);
  });

  it('URL snap dan script memakai sandbox secara default', () => {
    const service = serviceWith(ENV);
    expect(service.isProduction()).toBe(false);
    expect(service.snapScriptUrl()).toBe('https://app.sandbox.midtrans.com/snap/snap.js');
  });

  it('URL snap memakai production bila MIDTRANS_IS_PRODUCTION=true', () => {
    const service = serviceWith({ ...ENV, MIDTRANS_IS_PRODUCTION: 'true' });
    expect(service.snapScriptUrl()).toBe('https://app.midtrans.com/snap/snap.js');
  });

  it('membuat transaksi Snap: POST sandbox, Basic auth server key, gross dari item', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => ({
        token: 'snap-token-123',
        redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/transactions/snap-token-123',
      }),
    }));
    global.fetch = fetchMock as any;

    const result = await serviceWith(ENV).createSnapTransaction(dto);
    expect(result.token).toBe('snap-token-123');

    const [url, init] = fetchMock.mock.calls[0] as any[];
    expect(url).toBe('https://app.sandbox.midtrans.com/snap/v1/transactions');
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from(`${ENV.MIDTRANS_SERVER_KEY}:`).toString('base64')}`,
    );
    const body = JSON.parse(init.body);
    expect(body.transaction_details).toEqual({ order_id: 'LPK-TEST123', gross_amount: 25000 });
    expect(body.item_details).toHaveLength(2);
    expect(body.customer_details.email).toBe('budi@example.com');
    expect(body.enabled_payments).toEqual(['qris']);
  });

  it('melempar BadGateway bila Midtrans menolak transaksi', async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ status_message: 'invalid payment method' }),
    })) as any;
    await expect(serviceWith(ENV).createSnapTransaction(dto)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('melempar 503 bila belum dikonfigurasi', async () => {
    const keys = ['MIDTRANS_SERVER_KEY', 'MIDTRANS_CLIENT_KEY'];
    const prev = keys.map((k) => process.env[k]);
    keys.forEach((k) => {
      process.env[k] = '';
    });
    try {
      await expect(serviceWith({}).createSnapTransaction(dto)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    } finally {
      keys.forEach((k, i) => {
        if (prev[i] === undefined) delete process.env[k];
        else process.env[k] = prev[i];
      });
    }
  });

  it('memverifikasi signature webhook SHA512 dengan benar', () => {
    const signature = createHash('sha512')
      .update(`LPK-TEST12320025000${ENV.MIDTRANS_SERVER_KEY}`)
      .digest('hex');
    const service = serviceWith(ENV);
    expect(
      service.verifyNotificationSignature({
        orderId: 'LPK-TEST123',
        statusCode: '200',
        grossAmount: '25000',
        signatureKey: signature,
      }),
    ).toBe(true);
    expect(
      service.verifyNotificationSignature({
        orderId: 'LPK-TEST123',
        statusCode: '200',
        grossAmount: '25000',
        signatureKey: signature.replace(/^./, '0'),
      }),
    ).toBe(false);
  });

  it('memverifikasi dengan Signature Secret Key bila dikonfigurasi, tetap menerima Server Key', () => {
    const withSignature = serviceWith({
      ...ENV,
      MIDTRANS_SIGNATURE_KEY: 'sig-secret-value',
    });
    const bySignature = createHash('sha512')
      .update(`LPK-TEST12320025000sig-secret-value`)
      .digest('hex');
    const byServerKey = createHash('sha512')
      .update(`LPK-TEST12320025000${ENV.MIDTRANS_SERVER_KEY}`)
      .digest('hex');
    const base = { orderId: 'LPK-TEST123', statusCode: '200', grossAmount: '25000' };
    expect(withSignature.verifyNotificationSignature({ ...base, signatureKey: bySignature })).toBe(true);
    expect(withSignature.verifyNotificationSignature({ ...base, signatureKey: byServerKey })).toBe(true);
    expect(withSignature.verifyNotificationSignature({ ...base, signatureKey: 'salah-total' })).toBe(false);
  });

  it('memetakan status transaksi ke paymentStatus Lapaku', () => {
    const service = serviceWith(ENV);
    expect(service.mapTransactionStatus({ transactionStatus: 'settlement' })).toBe('dibayar');
    expect(
      service.mapTransactionStatus({ transactionStatus: 'capture', fraudStatus: 'accept' }),
    ).toBe('dibayar');
    expect(
      service.mapTransactionStatus({ transactionStatus: 'capture', fraudStatus: 'challenge' }),
    ).toBe('menunggu');
    expect(service.mapTransactionStatus({ transactionStatus: 'pending' })).toBe('menunggu');
    expect(service.mapTransactionStatus({ transactionStatus: 'deny' })).toBe('gagal');
    expect(service.mapTransactionStatus({ transactionStatus: 'expire' })).toBe('expired');
    expect(service.mapTransactionStatus({ transactionStatus: 'refund' })).toBe('refund');
  });
});
