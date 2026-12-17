import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
  emailVerified: boolean;
  /** URL foto profil Google (claim `picture`), bila akun Google memilikinya. */
  picture?: string;
};

/**
 * Verifikasi ID token Google di server (signature, issuer, audience =
 * GOOGLE_CLIENT_ID, masa berlaku) memakai katalog sertifikat publik Google.
 * Nama/email/sub dari frontend TIDAK pernah dipercaya mentah-mentah.
 */
@Injectable()
export class GoogleTokenVerifierService {
  private readonly logger = new Logger(GoogleTokenVerifierService.name);
  private readonly client = new OAuth2Client();

  constructor(private config: ConfigService) {}

  /**
   * Tukar authorization code (dari OAuth2 code client popup di frontend)
   * menjadi profil Google. Penukaran memakai GOOGLE_CLIENT_SECRET yang hanya
   * ada di server, lalu ID token hasil tukar tetap diverifikasi penuh.
   */
  async exchangeCodeForProfile(code: string): Promise<GoogleProfile> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    const clientSecret = this.config
      .get<string>('GOOGLE_CLIENT_SECRET')
      ?.trim();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'Login Google belum dikonfigurasi (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET kosong).',
      );
    }

    let idToken: string | undefined;
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          redirect_uri: 'postmessage',
        }),
      });
      const body = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      if (!response.ok || typeof body.id_token !== 'string') {
        const reason =
          typeof body.error === 'string' ? body.error : 'id_token kosong';
        this.logger.warn(
          `Penukaran kode Google gagal (HTTP ${response.status}): ${reason}`,
        );
        throw new UnauthorizedException(
          'Kode Google tidak valid atau sudah kedaluwarsa.',
        );
      }
      idToken = body.id_token;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      this.logger.error(
        'Gagal menghubungi endpoint token Google',
        error as Error,
      );
      throw new BadGatewayException(
        'Gagal memverifikasi akun Google. Coba lagi beberapa saat.',
      );
    }

    return this.verifyIdToken(idToken);
  }

  async verifyIdToken(idToken: string): Promise<GoogleProfile> {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    if (!clientId) {
      throw new ServiceUnavailableException(
        'Login Google belum dikonfigurasi (GOOGLE_CLIENT_ID kosong).',
      );
    }

    let payload: Record<string, unknown> | undefined;
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: clientId,
      });
      payload = ticket.getPayload() as Record<string, unknown> | undefined;
    } catch {
      throw new UnauthorizedException(
        'Token Google tidak valid atau kedaluwarsa.',
      );
    }

    const emailVerified =
      payload?.email_verified === true || payload?.email_verified === 'true';
    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      !emailVerified
    ) {
      throw new UnauthorizedException(
        'Token Google tidak valid atau email Google belum terverifikasi.',
      );
    }

    const picture =
      typeof payload.picture === 'string' && payload.picture.startsWith('https://')
        ? payload.picture.trim()
        : undefined;

    return {
      sub: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name:
        typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim()
          : payload.email.split('@')[0],
      emailVerified,
      ...(picture ? { picture } : {}),
    };
  }
}
