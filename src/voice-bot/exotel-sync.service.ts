import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

const EXOTEL_TIMEOUT_MS = 30_000;

export interface SyncResult {
  synced: number;
  skipped: number;
  errors: number;
}

/**
 * Syncs phone numbers, AI voicebots, and interaction history from the Exotel REST API.
 */
@Injectable()
export class ExotelSyncService {
  private readonly logger = new Logger(ExotelSyncService.name);
  private readonly apiKey: string;
  private readonly apiToken: string;
  private readonly accountSid: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.apiKey = this.config.get<string>('EXOTEL_API_KEY', '');
    this.apiToken = this.config.get<string>('EXOTEL_API_TOKEN', '');
    this.accountSid = this.config.get<string>('EXOTEL_ACCOUNT_SID', this.apiKey);
  }

  private get isConfigured(): boolean {
    return !!(this.apiKey && this.apiToken);
  }

  private get authHeader(): string {
    return `Basic ${Buffer.from(`${this.apiKey}:${this.apiToken}`).toString('base64')}`;
  }

  private async exotelFetch(url: string): Promise<any> {
    if (!this.isConfigured) {
      throw new Error('Exotel API credentials not configured (EXOTEL_API_KEY / EXOTEL_API_TOKEN)');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EXOTEL_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        headers: {
          Authorization: this.authHeader,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Exotel API error: HTTP ${response.status} ${response.statusText} — ${body.slice(0, 200)}`);
      }

      return response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  async syncPhoneNumbers(): Promise<{ synced: number; total: number }> {
    const urls = [
      `https://api.in.exotel.com/v1/Accounts/${this.accountSid}/IncomingPhoneNumbers.json`,
      `https://api.exotel.com/v1/Accounts/${this.accountSid}/IncomingPhoneNumbers.json`,
    ];
    let data: any = null;
    let lastErr: Error | null = null;
    for (const url of urls) {
      try {
        data = await this.exotelFetch(url);
        break;
      } catch (err) {
        lastErr = err as Error;
      }
    }
    if (!data && lastErr) throw lastErr;
    const numbers = data?.IncomingPhoneNumbers ?? data?.incoming_phone_numbers ?? [];
    if (!Array.isArray(numbers)) return { synced: 0, total: 0 };

    let synced = 0;
    for (const num of numbers) {
      const phoneNumber = num.PhoneNumber ?? num.phone_number ?? num.Number ?? '';
      if (!phoneNumber) continue;
      const sid = num.Sid ?? num.sid ?? null;
      const friendlyName = num.FriendlyName ?? num.friendly_name ?? null;

      await this.prisma.exotelPhoneNumber.upsert({
        where: { phone_number: phoneNumber },
        create: { phone_number: phoneNumber, friendly_name: friendlyName, exotel_sid: sid, is_active: true },
        update: { friendly_name: friendlyName, exotel_sid: sid, updated_at: new Date() },
      });
      synced++;
    }
    return { synced, total: numbers.length };
  }

  async syncBots(): Promise<{ synced: number; total: number; source?: string }> {
    const urls = [
      `https://voicebot.in.exotel.com/voicebot/api/v2/accounts/${this.accountSid}/bots`,
      `https://voicebot.in.exotel.com/voicebot/api/v1/accounts/${this.accountSid}/bots`,
      `https://api.in.exotel.com/v2/accounts/${this.accountSid}/bots`,
      `https://api.exotel.com/v2/accounts/${this.accountSid}/bots`,
    ];

    let bots: any[] = [];
    let source = 'exotel_api';
    for (const url of urls) {
      try {
        const data = await this.exotelFetch(url);
        const list = data?.bots ?? data?.data ?? data?.Bots ?? [];
        if (Array.isArray(list) && list.length > 0) {
          bots = list;
          break;
        }
      } catch (err) {
        this.logger.warn(`[SYNC-BOTS] ${url} failed: ${(err as Error).message}`);
      }
    }

    let synced = 0;
    for (const bot of bots) {
      const botId = bot.id ?? bot.bot_id ?? bot.BotId ?? '';
      if (!botId) continue;
      const botName = bot.name ?? bot.bot_name ?? bot.BotName ?? 'Unknown Bot';
      const version = bot.version ?? bot.bot_version ?? null;
      const description = bot.description ?? null;

      await this.prisma.exotelBot.upsert({
        where: { bot_id: String(botId) },
        create: { bot_id: String(botId), bot_name: botName, bot_version: version, description, is_active: true },
        update: { bot_name: botName, bot_version: version, description, updated_at: new Date() },
      });
      synced++;
    }

    // Fallback: also discover any bots seen in incoming webhook interactions
    if (synced === 0) {
      source = 'webhook_interactions';
      const seen = await this.prisma.exotelInteraction.findMany({
        where: { bot_id: { not: null } },
        distinct: ['bot_id'],
        select: { bot_id: true, bot_name: true, bot_version: true },
      });
      for (const row of seen) {
        if (!row.bot_id) continue;
        await this.prisma.exotelBot.upsert({
          where: { bot_id: row.bot_id },
          create: {
            bot_id: row.bot_id,
            bot_name: row.bot_name || `Exotel Bot (${row.bot_id.slice(0, 8)})`,
            bot_version: row.bot_version,
            is_active: true,
          },
          update: {
            ...(row.bot_name ? { bot_name: row.bot_name } : {}),
            updated_at: new Date(),
          },
        });
        synced++;
      }
    }

    return { synced, total: bots.length || synced, source };
  }

  async syncInteractionHistory(dateFrom?: Date, dateTo?: Date): Promise<SyncResult> {
    const from = dateFrom ?? new Date(Date.now() - 7 * 86400000);
    const to = dateTo ?? new Date();
    const result: SyncResult = { synced: 0, skipped: 0, errors: 0 };

    const fromStr = from.toISOString().split('T')[0];
    const toStr = to.toISOString().split('T')[0];
    const urls = [
      `https://api.in.exotel.com/v2/accounts/${this.accountSid}/call-details?from_date=${fromStr}&to_date=${toStr}&page_size=100`,
      `https://api.exotel.com/v2/accounts/${this.accountSid}/call-details?from_date=${fromStr}&to_date=${toStr}&page_size=100`,
      `https://api.in.exotel.com/v1/Accounts/${this.accountSid}/Calls.json?PageSize=100`,
    ];
    let data: any = null;
    let lastErr: Error | null = null;
    for (const url of urls) {
      try {
        data = await this.exotelFetch(url);
        break;
      } catch (err) {
        lastErr = err as Error;
        this.logger.warn(`[SYNC-CALLS] ${url} failed: ${(err as Error).message}`);
      }
    }
    if (!data && lastErr) throw lastErr;
    const items = data?.calls ?? data?.data ?? data?.interactions ?? data?.Calls ?? [];
    if (!Array.isArray(items)) return result;

    for (const item of items) {
      try {
        const interactionId =
          item.interaction_id ??
          item.id ??
          item.Sid ??
          item.call_sid ??
          `exotel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        const existing = await this.prisma.exotelInteraction.findUnique({
          where: { interaction_id: String(interactionId) },
        });
        if (existing) {
          result.skipped++;
          continue;
        }

        const transcriptJson = this.extractTranscriptJson(item);
        const transcriptText = this.formatTranscriptText(transcriptJson, item);

        await this.prisma.exotelInteraction.create({
          data: {
            interaction_id: String(interactionId),
            bot_id: item.bot_id ? String(item.bot_id) : null,
            call_sid: item.call_sid ?? item.Sid ?? null,
            customer_number: item.customer_number ?? item.From ?? item.caller_number ?? null,
            bot_name: item.bot_name ?? null,
            bot_version: item.bot_version ?? null,
            started_at: item.started_at || item.StartTime ? new Date(item.started_at ?? item.StartTime) : new Date(),
            ended_at: item.ended_at || item.EndTime ? new Date(item.ended_at ?? item.EndTime) : null,
            duration_seconds: item.duration_seconds ?? item.Duration ?? null,
            audio_url: this.extractAudioUrl(item),
            transcript_json: transcriptJson,
            transcript_text: transcriptText || null,
            status: item.status ? String(item.status) : null,
            metadata: item,
          },
        });
        result.synced++;
      } catch (itemErr) {
        this.logger.error(`[SYNC] Failed to sync interaction: ${(itemErr as Error).message}`);
        result.errors++;
      }
    }
    return result;
  }

  async getAudioForInteraction(interactionId: string): Promise<{ buffer: Buffer; contentType: string }> {
    const interaction = await this.prisma.exotelInteraction.findUnique({
      where: { interaction_id: interactionId },
      select: { audio_url: true },
    });
    if (!interaction?.audio_url) {
      throw new Error(`Interaction ${interactionId} not found or has no audio`);
    }

    const headers: Record<string, string> = {};
    if (interaction.audio_url.includes('exotel') && this.isConfigured) {
      headers['Authorization'] = this.authHeader;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EXOTEL_TIMEOUT_MS);

    try {
      const response = await fetch(interaction.audio_url, { headers, signal: controller.signal });
      if (!response.ok) throw new Error(`Audio fetch failed: HTTP ${response.status}`);
      const arrayBuffer = await response.arrayBuffer();
      let contentType = response.headers.get('content-type') || 'audio/mpeg';
      if (interaction.audio_url.endsWith('.wav')) contentType = 'audio/wav';
      return { buffer: Buffer.from(arrayBuffer), contentType };
    } finally {
      clearTimeout(timeout);
    }
  }

  async getDashboardStats() {
    const [totalInteractions, totalPhones, activeBots, activeAssignments, recentInteractions] =
      await Promise.all([
        this.prisma.exotelInteraction.count(),
        this.prisma.exotelPhoneNumber.count({ where: { is_active: true } }),
        this.prisma.exotelBot.count({ where: { is_active: true } }),
        this.prisma.exotelBotAssignment.count({ where: { is_active: true } }),
        this.prisma.exotelInteraction.count({
          where: { started_at: { gte: new Date(Date.now() - 30 * 86400000) } },
        }),
      ]);

    return {
      total_interactions: totalInteractions,
      interactions_last_30_days: recentInteractions,
      active_phone_numbers: totalPhones,
      active_bots: activeBots,
      active_assignments: activeAssignments,
    };
  }

  private extractAudioUrl(obj: any): string | null {
    if (!obj) return null;
    if (typeof obj === 'string') {
      if (
        obj.includes('recordings.exotel.com') ||
        (obj.startsWith('http') && (obj.endsWith('.mp3') || obj.endsWith('.wav')))
      ) {
        return obj;
      }
      return null;
    }
    if (typeof obj === 'object') {
      for (const key of Object.keys(obj)) {
        if (
          key.toLowerCase().includes('recording') ||
          key.toLowerCase().includes('audio') ||
          key.toLowerCase() === 'media_url'
        ) {
          if (typeof obj[key] === 'string' && obj[key].startsWith('http')) return obj[key];
        }
        const nested = this.extractAudioUrl(obj[key]);
        if (nested) return nested;
      }
    }
    return null;
  }

  private extractTranscriptJson(obj: any): any | null {
    for (const key of ['conversation_transcript', 'transcript', 'transcripts', 'messages', 'turns']) {
      if (obj?.[key]) return obj[key];
    }
    return null;
  }

  private formatTranscriptText(transcriptJson: any, item: any): string {
    if (Array.isArray(transcriptJson)) {
      return transcriptJson
        .map((t: any) =>
          typeof t === 'string'
            ? t
            : `${t.role || t.speaker || 'Speaker'}: ${t.content || t.text || t.message || ''}`,
        )
        .join('\n');
    }
    if (typeof transcriptJson === 'string') return transcriptJson;
    return item?.summary || '';
  }
}
