import { FinancePaymentMethod } from '@prisma/client';
import {
  financePaymentLabel,
  mapFinancePaymentMethod,
} from './finance-payment-method';

describe('mapFinancePaymentMethod', () => {
  it('memetakan channel Midtrans dan metode manual', () => {
    expect(mapFinancePaymentMethod('qris')).toBe(FinancePaymentMethod.qris);
    expect(mapFinancePaymentMethod('QRIS')).toBe(FinancePaymentMethod.qris);
    expect(mapFinancePaymentMethod('gopay')).toBe(FinancePaymentMethod.qris);
    expect(mapFinancePaymentMethod('ovo')).toBe(FinancePaymentMethod.qris);
    expect(mapFinancePaymentMethod('bank_transfer')).toBe(
      FinancePaymentMethod.transfer,
    );
    expect(mapFinancePaymentMethod('Transfer Bank')).toBe(
      FinancePaymentMethod.transfer,
    );
    expect(mapFinancePaymentMethod('Tunai di Kasir')).toBe(
      FinancePaymentMethod.kas,
    );
    expect(mapFinancePaymentMethod('Kas Toko')).toBe(FinancePaymentMethod.kas);
  });

  it('mengembalikan null untuk channel generik/tidak dikenal', () => {
    expect(mapFinancePaymentMethod('Online')).toBeNull();
    expect(mapFinancePaymentMethod('midtrans')).toBeNull();
    expect(mapFinancePaymentMethod(null)).toBeNull();
    expect(mapFinancePaymentMethod('')).toBeNull();
  });
});

describe('financePaymentLabel', () => {
  it('menamai channel online secara spesifik', () => {
    expect(financePaymentLabel('qris', 'Online')).toBe('Online · QRIS');
    expect(financePaymentLabel('gopay', 'Online')).toBe('Online · GoPay');
    expect(financePaymentLabel('bank_transfer', 'Online')).toBe(
      'Online · Bank Transfer',
    );
  });

  it('memakai label asal bila channel generik', () => {
    expect(financePaymentLabel('Online', 'Online')).toBe('Online');
    expect(financePaymentLabel(null, 'Transfer Bank')).toBe('Transfer Bank');
  });
});
