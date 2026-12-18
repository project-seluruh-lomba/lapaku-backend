import { Prisma } from '@prisma/client';
import { ApiExceptionFilter } from './api-exception.filter';

function mockHost() {
  const status = jest.fn().mockReturnThis();
  const json = jest.fn().mockReturnThis();
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status, json }),
    }),
  } as any;
  return { host, status, json };
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  it('memetakan transaksi kedaluwarsa P2028 menjadi 503 yang bisa dicoba lagi', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { host, status, json } = mockHost();
    const error = new Prisma.PrismaClientKnownRequestError(
      'Transaction already closed: A query cannot be executed on an expired transaction.',
      { code: 'P2028', clientVersion: '6.19.3' },
    );
    filter.catch(error, host);
    spy.mockRestore();
    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'TRANSACTION_TIMEOUT',
      }),
    );
    const body = json.mock.calls[0][0];
    expect(body.message).toMatch(/coba lagi/i);
  });

  it('kesalahan tak dikenal tetap 500 generik', () => {
    const { host, status, json } = mockHost();
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    filter.catch(new Error('boom'), host);
    spy.mockRestore();
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500 }),
    );
  });
});
