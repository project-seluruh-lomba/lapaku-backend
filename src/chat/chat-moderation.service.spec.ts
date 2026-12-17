import { BadRequestException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { ChatModerationService } from './chat-moderation.service';
import { ChatAttachmentGuard } from './chat-attachment.guard';

function createService(configValues: Record<string, string> = {}) {
  const prisma = {
    chatModerationLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const config = {
    get: jest.fn((key: string) => configValues[key]),
  };
  const service = new ChatModerationService(prisma as any, config as any);
  return { service, prisma, config };
}

describe('ChatModerationService', () => {
  it('meloloskan pesan teks normal', async () => {
    const { service } = createService();
    await expect(
      service.moderate(
        'Halo, apakah Kopi Arabika Gayo masih ready untuk besok pagi?',
      ),
    ).resolves.toEqual({ blocked: false });
  });

  it('tidak salah memblokir kode pesanan RTS dan angka stok', async () => {
    const { service } = createService();
    await expect(
      service.moderate('Pesanan RTS-20261208-AB12 stok 48 masih aman'),
    ).resolves.toEqual({ blocked: false });
  });

  it.each([
    '0812-3456-7890',
    '0812 3456 7890',
    '+62 812 3456 7890',
    '6281234567890',
    'nol delapan satu dua tiga empat lima enam tujuh delapan sembilan',
    'zero eight one two three four five six seven eight nine',
    'hubungi saya lewat WA ya kak',
    'wa.me/6281234567890',
    'email saya budi@example.com',
  ])('memblokir kontak pribadi: %s', async (text) => {
    const { service } = createService();
    const result = await service.moderate(text);
    expect(result).toMatchObject({
      blocked: true,
      type: 'contact',
      code: 'CHAT_CONTACT_BLOCKED',
    });
  });

  it.each([
    'dasar anjing kamu',
    'b4ngs4t banget',
    'a n j i n g',
    'fuck service ini',
    'i will kill you',
  ])('memblokir kata kasar/ancaman: %s', async (text) => {
    const { service } = createService();
    const result = await service.moderate(text);
    expect(result).toMatchObject({
      blocked: true,
      type: 'abuse',
      code: 'CHAT_ABUSE_BLOCKED',
    });
  });

  it('tidak salah memblokir kata normal yang mirip kata kasar', async () => {
    const { service } = createService();
    await expect(
      service.moderate('Tanaman begonia di toko saya berbunga'),
    ).resolves.toEqual({ blocked: false });
  });

  it('memakai hook AI opsional bila dikonfigurasi', async () => {
    const { service } = createService({
      MODERATION_AI_URL: 'https://ai.example.test/v1/chat/completions',
      MODERATION_AI_API_KEY: 'test-key',
    });
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'contact' } }],
      }),
    } as any);

    const result = await service.moderate('kita lanjut di luar saja ya');
    expect(result).toMatchObject({ blocked: true, type: 'contact' });
    fetchSpy.mockRestore();
  });

  it('kembali ke deteksi pola bila layanan AI gagal', async () => {
    const { service } = createService({
      MODERATION_AI_URL: 'https://ai.example.test/v1/chat/completions',
    });
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('network down'));

    await expect(service.moderate('Pesanan saya kapan siap?')).resolves.toEqual(
      { blocked: false },
    );
    await expect(service.moderate('hubungi saya via wa')).resolves.toMatchObject({
      blocked: true,
      type: 'contact',
    });
    fetchSpy.mockRestore();
  });

  it('menyimpan potongan pesan tersamar ke log moderasi', async () => {
    const { service, prisma } = createService();
    const masked = service.maskExcerpt(
      'Hubungi saya 0812-3456-7890 atau budi@example.com sekarang',
    );
    expect(masked).not.toContain('3456');
    expect(masked).not.toContain('budi@example.com');

    await service.recordViolation('conv-1', 'user-1', 'contact', '0812-3456-7890');
    expect(prisma.chatModerationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        conversationId: 'conv-1',
        senderId: 'user-1',
        type: 'contact',
      }),
    });
  });
});

describe('ChatAttachmentGuard', () => {
  function context(body: Record<string, unknown>): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          body,
          user: { id: 'user-1' },
          params: { id: 'conv-1' },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('menolak field lampiran dengan CHAT_ATTACHMENT_NOT_ALLOWED', async () => {
    const recordViolation = jest.fn().mockResolvedValue(undefined);
    const guard = new ChatAttachmentGuard({ recordViolation } as any);
    await expect(
      guard.canActivate(context({ body: 'halo', image: 'foto.jpg' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(recordViolation).toHaveBeenCalledWith(
      'conv-1',
      'user-1',
      'attachment',
      '[lampiran:image]',
    );
  });

  it('meloloskan body teks biasa', async () => {
    const guard = new ChatAttachmentGuard({ recordViolation: jest.fn() } as any);
    await expect(
      guard.canActivate(context({ body: 'halo kak' })),
    ).resolves.toBe(true);
  });
});
