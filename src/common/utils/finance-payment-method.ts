import { FinancePaymentMethod } from '@prisma/client';

/**
 * Klasifikasi metode pembayaran transaksi keuangan dari label/channel pembayaran.
 * Channel Midtrans (payment_type): `qris`, `bank_transfer`, `gopay`, `ovo`, dst;
 * metode manual dari pesanan: "Transfer Bank", "Tunai di Kasir", "QRIS Dinamis".
 * E-wallet dikelompokkan ke `qris` mengikuti konvensi label frontend
 * "QRIS / E-Wallet" pada klasifikasi keuangan.
 */
const EWALLET_KEYWORDS = [
  'gopay',
  'go-pay',
  'ovo',
  'dana',
  'shopeepay',
  'e-wallet',
  'ewallet',
  'e wallet',
];

export function mapFinancePaymentMethod(
  value?: string | null,
): FinancePaymentMethod | null {
  const normalized = (value || '').toLowerCase();
  if (!normalized) return null;
  if (normalized.includes('kas') || normalized.includes('tunai')) {
    return FinancePaymentMethod.kas;
  }
  if (normalized.includes('qris')) return FinancePaymentMethod.qris;
  if (EWALLET_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return FinancePaymentMethod.qris;
  }
  if (
    normalized.includes('bank') ||
    normalized.includes('virtual account') ||
    normalized === 'va' ||
    normalized.includes('transfer')
  ) {
    return FinancePaymentMethod.transfer;
  }
  return null;
}

/**
 * Label metode untuk transaksi keuangan. Channel online yang spesifik
 * (QRIS, GoPay, Bank BCA, dst) ditampilkan sebagai "Online · <channel>";
 * bila channel generik/tidak diketahui, pakai label asal pesanan.
 */
export function financePaymentLabel(
  channel?: string | null,
  fallback?: string | null,
): string {
  const normalized = (channel || '').toLowerCase();
  if (normalized.includes('qris')) return 'Online · QRIS';
  if (normalized.includes('gopay') || normalized.includes('go-pay')) {
    return 'Online · GoPay';
  }
  if (normalized.includes('ovo')) return 'Online · OVO';
  if (normalized.includes('dana')) return 'Online · DANA';
  if (normalized.includes('shopeepay')) return 'Online · ShopeePay';
  if (
    normalized.includes('e-wallet') ||
    normalized.includes('ewallet') ||
    normalized.includes('e wallet')
  ) {
    return 'Online · E-Wallet';
  }
  if (
    normalized.includes('bank') ||
    normalized.includes('virtual') ||
    normalized.includes('transfer')
  ) {
    return 'Online · Bank Transfer';
  }
  return fallback || 'Online';
}
