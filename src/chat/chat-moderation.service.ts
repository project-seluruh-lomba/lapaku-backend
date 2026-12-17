import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

export type ChatViolationType = 'contact' | 'abuse' | 'attachment';

export type ChatModerationResult =
  | { blocked: false }
  | {
      blocked: true;
      type: ChatViolationType;
      code: string;
      message: string;
    };

export const CHAT_BLOCK_CODES: Record<ChatViolationType, string> = {
  contact: 'CHAT_CONTACT_BLOCKED',
  abuse: 'CHAT_ABUSE_BLOCKED',
  attachment: 'CHAT_ATTACHMENT_NOT_ALLOWED',
};

export const CHAT_BLOCK_MESSAGES: Record<ChatViolationType, string> = {
  contact:
    'Pesan diblokir otomatis: dilarang membagikan nomor telepon/WhatsApp atau kontak pribadi di chat.',
  abuse:
    'Pesan diblokir otomatis karena mengandung kata kasar, ancaman, atau pelecehan. Jaga komunikasi tetap sopan.',
  attachment:
    'Pesan diblokir otomatis: chat hanya mendukung teks; lampiran gambar, video, suara, atau dokumen tidak didukung.',
};

const ZERO_WIDTH_PATTERN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const ORDER_CODE_PATTERN = /\brts[\s-]*\d{8}[\s-]*[a-z0-9]{2,}\b/gi;

const DIGIT_WORDS: Record<string, string> = {
  zero: '0',
  nol: '0',
  kosong: '0',
  oh: '0',
  one: '1',
  satu: '1',
  two: '2',
  dua: '2',
  three: '3',
  tiga: '3',
  four: '4',
  empat: '4',
  five: '5',
  lima: '5',
  six: '6',
  enam: '6',
  seven: '7',
  tujuh: '7',
  eight: '8',
  delapan: '8',
  lapan: '8',
  nine: '9',
  sembilan: '9',
};

// Nomor HP/WA Indonesia: 08xx, 628xx, +62 8xx dengan pemisah spasi/tanda hubung/titik/kurung.
const MOBILE_PHONE_PATTERN =
  /(?:\+?\b62|(?<!\d)0)[\s\-().]*8(?:[\s\-().]*\d){7,11}(?!\d)/;

const CONTACT_LINK_PATTERN =
  /(?:wa\.me|api\.whatsapp\.com|whatsapp\.com|t\.me|telegram\.me|telegram\.org|signal\.me|line\.me|m\.me|instagram\.com|facebook\.com)\//i;

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

const CONTACT_INVITATION_PATTERNS: RegExp[] = [
  /\b(?:hubungi|kontak|telepon|telp|call|sms|chat|dm|inbox|add|tambah)\s+(?:saya|aku|kami|gue|gw|ane)\b/,
  /\b(?:nomor|no|nomer)\s+(?:wa|whatsapp|hp|handphone|telepon|telp|telpon)\b/,
  /\b(?:wa|whatsapp)\s+(?:saya|aku|kami|admin|nya)\b/,
  /\b(?:akun|ig|instagram|tiktok|telegram|shopee|tokopedia)\s+(?:saya|aku|kami)\b/,
  /\bdi\s+luar\s+(?:aplikasi|ratis|platform)\b/,
  /\b(?:chat|hubungi|kontak)\s+(?:langsung\s+)?(?:ke|via|lewat)\s+(?:wa|whatsapp|telegram|ig|instagram|luar)\b/,
];

const ABUSE_WORDS = [
  // Indonesia
  'anjing',
  'anjir',
  'bangsat',
  'bajingan',
  'babi',
  'goblok',
  'goblog',
  'tolol',
  'bego',
  'kampret',
  'brengsek',
  'keparat',
  'jancok',
  'jancuk',
  'kontol',
  'memek',
  'pukimak',
  'ngentot',
  'ngentod',
  'entot',
  'coli',
  'perek',
  'lonte',
  'pelacur',
  'sundal',
  'bokep',
  'porno',
  'mampus',
  'bunuh',
  'kubunuh',
  'bacok',
  'tikam',
  'hajar',
  // Inggris
  'fuck',
  'fuckyou',
  'fucking',
  'fucker',
  'motherfucker',
  'shit',
  'bullshit',
  'bitch',
  'bastard',
  'asshole',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'nigger',
  'faggot',
  'retard',
  'porn',
  'sex',
  'sexy',
];

const ABUSE_PHRASES = [
  'kill you',
  'i will kill',
  'bunuh kamu',
  'bunuh kau',
  'bunuh lu',
  'bunuh lo',
  'habisi kamu',
  'hajar kamu',
];

const SUFFIX_PATTERN =
  /^(?:nya|ku|mu|lu|kau|an|i|e|in|kan|lah|kah|pun|s|es|ed|ing|er|ers|y|z)$/;

@Injectable()
export class ChatModerationService {
  private readonly logger = new Logger(ChatModerationService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  /** Hanya teks yang akan disimpan yang dipindai (1–1000 karakter). */
  async moderate(text: string): Promise<ChatModerationResult> {
    const local = this.detectLocally(text);
    if (local) return this.blocked(local);

    const aiCategory = await this.scanWithAi(text);
    if (aiCategory) return this.blocked(aiCategory);

    return { blocked: false };
  }

  /** Pindai lalu lempar 400 berkode bila pesan melanggar. */
  async assertAllowed(conversationId: string, senderId: string, text: string) {
    const result = await this.moderate(text);
    if (!result.blocked) return;

    await this.recordViolation(conversationId, senderId, result.type, text);
    throw new BadRequestException({
      message: result.message,
      code: result.code,
    });
  }

  async recordViolation(
    conversationId: string,
    senderId: string,
    type: ChatViolationType,
    rawText: string,
  ) {
    if (!conversationId || !senderId) return;
    try {
      await this.prisma.chatModerationLog.create({
        data: {
          conversationId,
          senderId,
          type,
          // Isi asli hanya untuk ditampilkan kembali ke pengirim; audit memakai excerpt tersamar.
          body: rawText.slice(0, 1000),
          excerpt: this.maskExcerpt(rawText),
        },
      });
    } catch (error) {
      // Audit tidak boleh membuat pesan yang diblokir lolos; cukup catat kegagalan log.
      this.logger.warn(
        `Gagal mencatat log moderasi chat: ${(error as Error).message}`,
      );
    }
  }

  /** Samarkan potongan pesan untuk audit internal (nomor/email disamarkan). */
  maskExcerpt(text: string): string {
    const compact = text.replace(/\s+/g, ' ').trim();
    const masked = compact
      .replace(EMAIL_PATTERN, (value) => `${value[0]}***@***`)
      .replace(/\+?\d[\d\s\-().]{6,}\d/g, (value) => {
        const digits = value.replace(/\D/g, '');
        if (digits.length < 7) return value;
        return `${digits.slice(0, 2)}${'*'.repeat(Math.max(3, digits.length - 4))}${digits.slice(-2)}`;
      });
    return masked.length > 160 ? `${masked.slice(0, 157)}...` : masked;
  }

  private blocked(type: ChatViolationType): ChatModerationResult {
    return {
      blocked: true,
      type,
      code: CHAT_BLOCK_CODES[type],
      message: CHAT_BLOCK_MESSAGES[type],
    };
  }

  // ------------------------------------------------------------------ lokal

  private detectLocally(text: string): ChatViolationType | null {
    if (this.containsContact(text)) return 'contact';
    if (this.containsAbuse(text)) return 'abuse';
    return null;
  }

  private containsContact(text: string): boolean {
    const base = text
      .normalize('NFKC')
      .replace(ZERO_WIDTH_PATTERN, '')
      .replace(ORDER_CODE_PATTERN, ' ')
      .toLowerCase();

    if (CONTACT_LINK_PATTERN.test(base) || EMAIL_PATTERN.test(base)) {
      return true;
    }

    // Ejaan tersamar: "nol delapan satu dua..." / "zero eight one two..." → angka.
    const spelledDigits = this.replaceDigitWords(base);

    if (MOBILE_PHONE_PATTERN.test(spelledDigits)) return true;
    if (MOBILE_PHONE_PATTERN.test(this.maskLeetDigits(spelledDigits))) {
      return true;
    }

    const normalizedWords = this.normalizeLeetText(base);
    const spacedWords = normalizedWords.replace(/[^a-z]+/g, ' ').trim();
    return CONTACT_INVITATION_PATTERNS.some((pattern) =>
      pattern.test(spacedWords),
    );
  }

  private replaceDigitWords(text: string): string {
    return text.replace(
      /\b(zero|nol|kosong|oh|one|satu|two|dua|three|tiga|four|empat|five|lima|six|enam|seven|tujuh|eight|delapan|lapan|nine|sembilan)\b/g,
      (word) => DIGIT_WORDS[word] ?? word,
    );
  }

  /**
   * Leetspeak khusus token mirip nomor (mis. "O8l2-3456-7890"):
   * hanya huruf o/l/i pada token yang didominasi angka yang diubah.
   */
  private maskLeetDigits(text: string): string {
    return text.replace(/\S+/g, (token) => {
      const digitCount = (token.match(/\d/g) ?? []).length;
      if (digitCount < 4) return token;
      return token
        .replace(/o/g, '0')
        .replace(/[li]/g, '1');
    });
  }

  private containsAbuse(text: string): boolean {
    const normalized = this.normalizeLeetText(text);
    const rawTokens = normalized
      .replace(/[^a-z]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    // Gabungkan deretan huruf tunggal ("a n j i n g") menjadi satu kata.
    const tokens: string[] = [];
    let run = '';
    for (const token of rawTokens) {
      if (token.length === 1) {
        run += token;
        continue;
      }
      if (run) {
        tokens.push(run);
        run = '';
      }
      tokens.push(token);
    }
    if (run) tokens.push(run);

    const joined = tokens.join(' ');
    if (ABUSE_PHRASES.some((phrase) => joined.includes(phrase))) {
      return true;
    }

    return tokens.some((token) =>
      ABUSE_WORDS.some((word) => this.wordMatches(token, word)),
    );
  }

  private wordMatches(token: string, word: string): boolean {
    if (token === word) return true;
    if (token.startsWith(word)) {
      const rest = token.slice(word.length);
      if (SUFFIX_PATTERN.test(rest)) return true;
    }
    return word.length >= 5 && token.includes(word);
  }

  /** Huruf kecil + leetspeak + hapus karakter nol-lebar; sisakan huruf & spasi. */
  private normalizeLeetText(text: string): string {
    return text
      .normalize('NFKC')
      .toLowerCase()
      .replace(ZERO_WIDTH_PATTERN, '')
      .replace(/[@4]/g, 'a')
      .replace(/3/g, 'e')
      .replace(/[1!|]/g, 'i')
      .replace(/0/g, 'o')
      .replace(/[5$]/g, 's')
      .replace(/7/g, 't')
      .replace(/2/g, 'z')
      .replace(/6/g, 'g')
      .replace(/8/g, 'b')
      .replace(/9/g, 'g');
  }

  // --------------------------------------------------------------- AI opsional

  /**
   * Hook layanan moderasi AI (endpoint OpenAI-compatible /chat/completions).
   * Aktif hanya bila MODERATION_AI_URL diisi. Bila layanan gagal/tidak tersedia,
   * deteksi pola lokal di atas tetap menjadi jaring pengaman dan pesan lolos.
   */
  private async scanWithAi(
    text: string,
  ): Promise<'contact' | 'abuse' | null> {
    const url = this.config.get<string>('MODERATION_AI_URL')?.trim();
    if (!url) return null;

    const apiKey = this.config.get<string>('MODERATION_AI_API_KEY')?.trim();
    const model =
      this.config.get<string>('MODERATION_AI_MODEL')?.trim() || 'gpt-4o-mini';
    const timeoutMs = Number(
      this.config.get<string>('MODERATION_AI_TIMEOUT_MS') ?? 4000,
    );
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 4000,
    );

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 12,
          messages: [
            {
              role: 'system',
              content:
                'Kamu moderator chat marketplace. Klasifikasikan pesan pengguna ke salah satu: "contact" (berbagi nomor telepon/WhatsApp/email/akun atau ajakan menghubungi di luar platform), "abuse" (kata kasar, ancaman, pelecehan, konten seksual), atau "safe". Balas hanya satu kata: contact, abuse, atau safe.',
            },
            { role: 'user', content: text },
          ],
        }),
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const payload = (await response.json().catch(() => null)) as {
        choices?: { message?: { content?: string } }[];
        category?: string;
      } | null;
      const raw = String(
        payload?.choices?.[0]?.message?.content ?? payload?.category ?? '',
      ).toLowerCase();
      const match = raw.match(/\b(contact|abuse|safe)\b/);
      if (!match || match[1] === 'safe') return null;
      return match[1] as 'contact' | 'abuse';
    } catch (error) {
      this.logger.warn(
        `Layanan moderasi AI tidak tersedia, memakai deteksi pola: ${(error as Error).message}`,
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
