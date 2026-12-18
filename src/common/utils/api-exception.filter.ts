import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse() as Record<string, unknown> | string;
      const resObj = typeof res === 'object' && res ? res : { message: res };
      const rawMessage = resObj.message;
      const message = Array.isArray(rawMessage)
        ? String(rawMessage[0])
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;
      const errors = Array.isArray(rawMessage)
        ? rawMessage.map(String)
        : undefined;
      response.status(status).json({
        statusCode: status,
        message,
        ...(typeof resObj.code === 'string' ? { code: resObj.code } : {}),
        ...(errors ? { errors } : {}),
      });
      return;
    }

    console.error(exception);

    // Transaksi kedaluwarsa (P2028): jangan tampilkan 500 generik —
    // pelanggan cukup mencoba lagi sesaat (server/database sedang lambat).
    if (
      exception instanceof Prisma.PrismaClientKnownRequestError &&
      exception.code === 'P2028'
    ) {
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          'Server sedang lambat memproses permintaan. Coba lagi sebentar.',
        code: 'TRANSACTION_TIMEOUT',
      });
      return;
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      message: 'Terjadi kesalahan pada server',
    });
  }
}
