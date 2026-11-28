import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const LANDMARK_DICT: Record<string, string[]> = {
  'ரயில்வே': ['railway', 'station'],
  'ரயில்': ['railway', 'station'],
  'ஸ்டேஷன்': ['station'],
  'கேட்': ['gate'],
  'மாரியம்மன்': ['mariamman'],
  'கோவில்': ['temple', 'kovil'],
  'கோயில்': ['temple', 'kovil'],
  'கல்லூரி': ['college'],
  'பள்ளி': ['school'],
  'மருத்துவமனை': ['hospital'],
  'பேருந்து': ['bus', 'stand'],
  'பஸ்': ['bus', 'stand'],
  'நிலையம்': ['stand', 'station'],
  'சந்தை': ['market'],
  'மார்க்கெட்': ['market'],
  'பாலம்': ['bridge'],
  'ரோடு': ['road'],
  'வீதி': ['street'],
  'தெரு': ['street'],
  'நகர்': ['nagar'],
  'காலனி': ['colony'],
  'செக்போஸ்ட்': ['checkpost'],
};

@Injectable()
export class VoiceBotService {
  private readonly logger = new Logger(VoiceBotService.name);

  constructor(private readonly prisma: PrismaService) {}

  private normalizeServiceType(rawService = '', rawDesc = ''): string {
    const combinedText = `${rawService.toLowerCase()} ${rawDesc.toLowerCase()}`;

    if (
      ['light', 'street', 'விளக்கு', 'லைட்', 'bulb', 'பல்பு', 'pole', 'போஸ்ட்', 'கம்பம்', 'lamp', 'eriyala', 'எரியல', 'வெளிச்சம்', 'கரண்ட்'].some(
        (kw) => combinedText.includes(kw),
      )
    ) {
      return 'street_light';
    }
    if (
      ['water', 'தண்ணீர்', 'தண்ணி', 'குடிநீர்', 'pipe', 'பைப்', 'leak', 'கசிவு', 'pressure', 'டேப்', 'குழாய்'].some(
        (kw) => combinedText.includes(kw),
      )
    ) {
      return 'water';
    }
    if (['garb', 'waste', 'குப்பை', 'trash', 'dustbin', 'தொட்டி'].some((kw) => combinedText.includes(kw))) {
      return 'garbage';
    }
    if (['drain', 'சாக்கடை', 'கழிவுநீர்', 'அடைப்பு'].some((kw) => combinedText.includes(kw))) {
      return 'drainage';
    }
    return 'general';
  }

  private async resolveOrgUnitForBot(data: {
    org_unit_id?: number | string;
    branch_code?: string;
    ivr_number?: string;
    call_to?: string;
    pole_id?: string;
  }) {
    if (data.org_unit_id != null) {
      const id = Number(data.org_unit_id);
      if (Number.isInteger(id) && id > 0) {
        const unit = await this.prisma.orgUnit.findFirst({
          where: { id, is_active: true, is_deleted: false },
        });
        if (unit) return unit;
      }
    }

    if (data.branch_code) {
      const unit = await this.prisma.orgUnit.findFirst({
        where: { branch_code: data.branch_code.trim(), is_active: true, is_deleted: false },
      });
      if (unit) return unit;
    }

    const ivrTarget = (data.ivr_number || data.call_to || '').trim();
    if (ivrTarget) {
      const unit = await this.prisma.orgUnit.findFirst({
        where: { ivr_number: ivrTarget, is_active: true, is_deleted: false },
      });
      if (unit) return unit;

      const phone = await this.prisma.exotelPhoneNumber.findFirst({
        where: { phone_number: ivrTarget, is_active: true },
      });
      if (phone?.assigned_org_id) {
        const assignedUnit = await this.prisma.orgUnit.findFirst({
          where: { id: phone.assigned_org_id, is_active: true, is_deleted: false },
        });
        if (assignedUnit) return assignedUnit;
      }
    }

    if (data.pole_id) {
      const cleanPole = String(data.pole_id).trim();
      const poles = await this.prisma.electricPole.findMany({
        where: {
          OR: [
            { keypad_id: cleanPole },
            { pole_number: { equals: cleanPole, mode: 'insensitive' } },
          ],
          org_unit: { is_active: true, is_deleted: false },
        },
        include: { org_unit: true },
        take: 2,
      });
      if (poles.length === 1 && poles[0].org_unit) {
        return poles[0].org_unit;
      }
    }

    return null;
  }

  private async pickFieldWorker(
    orgUnitId: number,
    serviceType: string,
  ): Promise<{ field: 'assigned_electrician_id' | 'assigned_plumber_id'; userId: number } | null> {
    const targetRole =
      serviceType === 'street_light'
        ? 'electrician'
        : serviceType === 'water'
          ? 'plumber'
          : null;
    if (!targetRole) return null;

    const workers = await this.prisma.user.findMany({
      where: {
        primary_org_unit_id: orgUnitId,
        is_active: true,
        is_deleted: false,
        OR: [
          { role: targetRole },
          { user_roles: { some: { org_unit_id: orgUnitId, role: { name: targetRole, is_active: true } } } },
        ],
      },
      select: { id: true },
    });
    if (workers.length === 0) return null;

    const field =
      targetRole === 'electrician' ? 'assigned_electrician_id' : 'assigned_plumber_id';
    const openCounts = await this.prisma.complaint.groupBy({
      by: [field],
      where: {
        [field]: { in: workers.map((w) => w.id) },
        status: { in: ['pending', 'assigned', 'in_progress'] },
      },
      _count: { _all: true },
    });
    const countMap = new Map<number, number>();
    for (const row of openCounts) {
      const uid = row[field];
      if (uid != null) countMap.set(uid, row._count._all);
    }
    workers.sort((a, b) => (countMap.get(a.id) ?? 0) - (countMap.get(b.id) ?? 0));
    return { field, userId: workers[0].id };
  }

  async createBotComplaint(data: {
    service_type?: string;
    ward_number?: number | string;
    pole_id?: string;
    issue_description?: string;
    caller_phone?: string;
    call_to?: string;
    ivr_number?: string;
    branch_code?: string;
    org_unit_id?: number | string;
  }): Promise<{
    success: boolean;
    complaint_id: string;
    service: string;
    ward: number | null;
    branch: string | null;
    message: string;
  }> {
    this.logger.log(`[BOT-TOOL] Received complaint from AI bot: ${JSON.stringify(data)}`);

    const orgUnit = await this.resolveOrgUnitForBot(data);
    const orgUnitId = orgUnit?.id ?? null;

    let wardId: number | null = null;
    let resolvedWardNumber: number | null = null;

    if (orgUnitId != null && data.ward_number) {
      const wardNum = parseInt(String(data.ward_number).replace(/\D/g, ''), 10);
      if (!isNaN(wardNum)) {
        resolvedWardNumber = wardNum;
        const ward = await this.prisma.ward.findFirst({
          where: { org_unit_id: orgUnitId, ward_number: wardNum },
        });
        if (ward) wardId = ward.id;
      }
    }

    const serviceType = this.normalizeServiceType(data.service_type, data.issue_description);

    let poleId: number | null = null;
    if (orgUnitId != null && data.pole_id && serviceType === 'street_light') {
      const cleanPole = String(data.pole_id).trim();
      const pole = await this.prisma.electricPole.findFirst({
        where: {
          org_unit_id: orgUnitId,
          OR: [
            { keypad_id: cleanPole },
            { pole_number: { contains: cleanPole, mode: 'insensitive' } },
          ],
        },
      });
      if (pole) {
        poleId = pole.id;
        if (!wardId && pole.ward_id) wardId = pole.ward_id;
      }
    }

    const desc = data.issue_description || '';
    const isCritical = ['wire', 'spark', 'shock', 'கம்பி', 'அறுந்து', 'burst'].some((kw) =>
      desc.toLowerCase().includes(kw),
    );

    const callerPhoneStr = data.caller_phone ? String(data.caller_phone).trim() : null;
    const cleanDescription = desc
      ? callerPhoneStr && !desc.includes(callerPhoneStr)
        ? `${desc} (Caller: ${callerPhoneStr})`
        : desc
      : `AI Voicebot ${serviceType} complaint from ${callerPhoneStr || 'citizen'}`;

    const assignment =
      orgUnitId != null ? await this.pickFieldWorker(orgUnitId, serviceType) : null;

    const status =
      orgUnitId == null
        ? 'manual_review'
        : assignment != null
          ? 'assigned'
          : 'pending';

    const complaint = await this.prisma.complaint.create({
      data: {
        org_unit_id: orgUnitId,
        ward_id: wardId,
        pole_id: poleId,
        complaint_type: serviceType,
        description: cleanDescription,
        status,
        urgency_level: isCritical ? 'critical' : 'medium',
        guest_phone: callerPhoneStr,
        ...(assignment
          ? { [assignment.field]: assignment.userId, assigned_at: new Date() }
          : {}),
      },
    });

    const prefix = orgUnit?.branch_code || (orgUnitId == null ? 'REV' : 'CMP');
    const formattedId = `${prefix}-${complaint.id}`;
    this.logger.log(
      `[BOT-TOOL] Created complaint #${complaint.id} (${formattedId}) org_unit=${orgUnitId} status=${status}`,
    );

    return {
      success: true,
      complaint_id: formattedId,
      service: serviceType,
      ward: resolvedWardNumber,
      branch: orgUnit?.name ?? null,
      message: orgUnit
        ? `Complaint #${formattedId} successfully registered for ${orgUnit.name}.`
        : `Complaint #${formattedId} queued for manual branch routing review.`,
    };
  }

  async fetchBotComplaints(data: {
    caller_phone?: string;
    complaint_id?: string | number;
    service_type?: string;
  }): Promise<{
    success: boolean;
    total_complaints: number;
    complaints: Array<{
      complaint_id: string;
      service_type: string;
      status: string;
      ward_number: string | number | null;
      description: string;
      created_date: string;
      is_resolved: boolean;
    }>;
    message: string;
    tracking_info: string;
  }> {
    this.logger.log(`[BOT-TOOL] Fetching complaints for: ${JSON.stringify(data)}`);

    try {
      const whereConditions: any[] = [];

      if (data.complaint_id) {
        const cleanId = parseInt(String(data.complaint_id).replace(/\D/g, ''), 10);
        if (!isNaN(cleanId)) whereConditions.push({ id: cleanId });
      }

      if (data.caller_phone) {
        const phone = String(data.caller_phone).trim();
        const last10Digits = phone.replace(/\D/g, '').slice(-10);
        whereConditions.push({
          OR: [
            { guest_phone: { contains: last10Digits || phone } },
            { description: { contains: last10Digits || phone } },
          ],
        });
      }

      if (data.service_type) {
        const serviceType = this.normalizeServiceType(data.service_type);
        whereConditions.push({
          complaint_type: { contains: serviceType, mode: 'insensitive' },
        });
      }

      const records = await this.prisma.complaint.findMany({
        where: whereConditions.length > 0 ? { OR: whereConditions } : {},
        orderBy: { created_at: 'desc' },
        take: 5,
        include: {
          ward: { select: { ward_number: true, name_en: true, name_ta: true } },
        },
      });

      const complaintsList = records.map((c) => ({
        complaint_id: `MTP-${c.id}`,
        service_type: c.complaint_type || 'general',
        status: c.status || 'pending',
        ward_number: c.ward?.ward_number ?? c.ward_number ?? null,
        description: c.description || 'No description provided',
        created_date: c.created_at.toISOString().split('T')[0],
        is_resolved: c.status?.toLowerCase() === 'resolved' || c.status?.toLowerCase() === 'closed',
      }));

      const count = complaintsList.length;
      let message = 'No existing complaints found for this caller/ID.';
      if (count > 0) {
        const active = complaintsList.filter((c) => !c.is_resolved);
        if (active.length > 0) {
          const latest = active[0];
          message = `Found ${count} existing complaint(s). Most recent active complaint is #${latest.complaint_id} for ${latest.service_type} in Ward ${latest.ward_number ?? 'N/A'}, currently with status: ${latest.status}.`;
        } else {
          message = `Found ${count} existing complaint(s), all of which are already resolved.`;
        }
      }

      return {
        success: true,
        total_complaints: count,
        complaints: complaintsList,
        message,
        tracking_info:
          'Citizens can also track live progress and submit feedback via the Sengotics Citizen Portal / App.',
      };
    } catch (err) {
      this.logger.error(`[BOT-TOOL] Error fetching complaints: ${(err as Error).message}`);
      return {
        success: true,
        total_complaints: 0,
        complaints: [],
        message: 'No existing complaints found.',
        tracking_info: 'Citizens can track complaints on the Sengotics Citizen Mobile App.',
      };
    }
  }

  async lookupInfra(data: {
    pole_id?: string;
    ward_number?: number | string;
    area_name?: string;
  }): Promise<{
    success: boolean;
    found: boolean;
    pole_details?: {
      pole_number: string;
      keypad_id: string | null;
      ward_number: number | null;
      ward_name: string | null;
      landmark?: string | null;
      location: string | null;
    } | null;
    ward_details?: {
      ward_number: number;
      name_en: string | null;
      name_ta: string | null;
    } | null;
    candidate_poles?: Array<{
      pole_number: string;
      keypad_id: string | null;
      ward_number?: number | null;
      landmark?: string;
    }>;
    message: string;
  }> {
    this.logger.log(`[BOT-TOOL] Infrastructure lookup: ${JSON.stringify(data)}`);

    try {
      let poleResult: any = null;
      let wardResult: any = null;

      if (data.pole_id) {
        const cleanPole = String(data.pole_id).trim();
        const pole = await this.prisma.electricPole.findFirst({
          where: {
            OR: [
              { keypad_id: cleanPole },
              { pole_number: { contains: cleanPole, mode: 'insensitive' } },
            ],
          },
          include: {
            ward: { select: { ward_number: true, name_en: true, name_ta: true } },
          },
        });

        if (pole) {
          poleResult = {
            pole_number: pole.pole_number,
            keypad_id: pole.keypad_id,
            ward_number: pole.ward?.ward_number ?? null,
            ward_name: pole.ward?.name_en ?? null,
            location: pole.pole_number,
          };
          if (pole.ward) {
            wardResult = {
              ward_number: pole.ward.ward_number,
              name_en: pole.ward.name_en,
              name_ta: pole.ward.name_ta,
            };
          }
        }
      }

      let wardRecord: any = null;
      if (data.ward_number) {
        const wardNum = parseInt(String(data.ward_number).replace(/\D/g, ''), 10);
        if (!isNaN(wardNum)) {
          wardRecord = await this.prisma.ward.findFirst({ where: { ward_number: wardNum } });
          if (wardRecord) {
            wardResult = {
              ward_number: wardRecord.ward_number,
              name_en: wardRecord.name_en,
              name_ta: wardRecord.name_ta,
            };
          }
        }
      }

      let candidatePoles: any[] = [];
      if (data.area_name || (!poleResult && wardRecord)) {
        const rawArea = String(data.area_name || '').trim().toLowerCase();
        const tokens: string[] = [];
        for (const [ta, enList] of Object.entries(LANDMARK_DICT)) {
          if (rawArea.includes(ta.toLowerCase())) tokens.push(...enList);
        }
        rawArea.split(/[\s,;-]+/).forEach((w) => {
          if (w.length > 2) tokens.push(w);
        });

        const dbPoles = await this.prisma.electricPole.findMany({
          where: wardRecord ? { ward_id: wardRecord.id } : {},
          include: {
            ward: { select: { ward_number: true, name_en: true, name_ta: true } },
          },
          take: 200,
        });

        if (tokens.length > 0) {
          const scored = dbPoles
            .map((p) => {
              const lmStr = (p.landmarks || []).join(' ').toLowerCase();
              const pNo = (p.pole_number || '').toLowerCase();
              const wName = `${p.ward?.name_en || ''} ${p.ward?.name_ta || ''}`.toLowerCase();
              let score = p.ward_id ? 5 : 0;
              for (const t of tokens) {
                if (lmStr.includes(t)) score += 4;
                if (pNo.includes(t)) score += 5;
                if (wName.includes(t)) score += 3;
              }
              return { pole: p, score };
            })
            .sort((a, b) => b.score - a.score);

          const topMatches = scored.filter((s) => s.score > 5);
          if (topMatches.length > 0 && !poleResult) {
            const best = topMatches[0].pole;
            poleResult = {
              pole_number: best.pole_number,
              keypad_id: best.keypad_id,
              ward_number: best.ward?.ward_number ?? null,
              ward_name: best.ward?.name_en ?? null,
              landmark: best.landmarks?.join('; ') || best.pole_number,
              location: best.pole_number,
            };
            if (!wardResult && best.ward) {
              wardResult = {
                ward_number: best.ward.ward_number,
                name_en: best.ward.name_en,
                name_ta: best.ward.name_ta,
              };
            }
          }
          candidatePoles = topMatches.slice(0, 3).map((m) => m.pole);
        } else if (wardRecord) {
          candidatePoles = dbPoles.slice(0, 3);
          if (!poleResult && candidatePoles.length > 0) {
            const first = candidatePoles[0];
            poleResult = {
              pole_number: first.pole_number,
              keypad_id: first.keypad_id,
              ward_number: first.ward?.ward_number ?? null,
              ward_name: first.ward?.name_en ?? null,
              landmark: first.landmarks?.join('; ') || first.pole_number,
              location: first.pole_number,
            };
          }
        }

        if (!wardResult && data.area_name) {
          const area = String(data.area_name).trim();
          const ward = await this.prisma.ward.findFirst({
            where: {
              OR: [
                { name_en: { contains: area, mode: 'insensitive' } },
                { name_ta: { contains: area, mode: 'insensitive' } },
              ],
            },
          });
          if (ward) {
            wardResult = {
              ward_number: ward.ward_number,
              name_en: ward.name_en,
              name_ta: ward.name_ta,
            };
          }
        }
      }

      const isFound = Boolean(poleResult || wardResult);
      let msg = 'No matching pole or ward found in live database.';
      if (poleResult) {
        const lmText = poleResult.landmark ? ` (Landmark: ${poleResult.landmark})` : '';
        msg = `Pole ${poleResult.pole_number} is verified in Ward ${poleResult.ward_number || 'N/A'} (${poleResult.ward_name || ''})${lmText}.`;
      } else if (wardResult) {
        const poleListStr =
          candidatePoles.length > 0
            ? ` Poles in this ward: ${candidatePoles.map((p) => `${p.pole_number} (${p.landmarks?.[0] || 'active'})`).join(', ')}.`
            : '';
        msg = `Ward ${wardResult.ward_number} (${wardResult.name_en || ''}) is verified in Mettupalayam Municipality.${poleListStr}`;
      }

      return {
        success: true,
        found: isFound,
        pole_details: poleResult,
        ward_details: wardResult,
        candidate_poles: candidatePoles.map((p) => ({
          pole_number: p.pole_number,
          keypad_id: p.keypad_id,
          ward_number: p.ward?.ward_number,
          landmark: p.landmarks?.[0] || '',
        })),
        message: msg,
      };
    } catch (err) {
      this.logger.error(`[BOT-TOOL] Lookup error: ${(err as Error).message}`);
      return {
        success: false,
        found: false,
        pole_details: null,
        ward_details: null,
        message: 'Database lookup error.',
      };
    }
  }

  async handleBotSessionEnd(payload: any): Promise<{ success: boolean }> {
    this.logger.log(`[BOT-WEBHOOK] Payload received: ${JSON.stringify(payload).slice(0, 500)}`);

    try {
      const findRecordingUrl = (obj: any): string | null => {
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
            const val = obj[key];
            if (
              key.toLowerCase().includes('recording') ||
              key.toLowerCase().includes('audio') ||
              key.toLowerCase().includes('media') ||
              key.toLowerCase().includes('url')
            ) {
              if (typeof val === 'string' && val.startsWith('http')) return val;
            }
            const nested = findRecordingUrl(val);
            if (nested) return nested;
          }
        }
        return null;
      };

      const formatTurns = (arr: any[]): string =>
        arr
          .map((item: any) => {
            if (typeof item === 'string') return item;
            const speaker =
              item.role || item.speaker || item.sender || item.from || (item.is_user ? 'Citizen' : 'AI Assistant');
            const text = item.content || item.message || item.text || item.transcript || item.utterance || '';
            return `${speaker}: ${text}`;
          })
          .join('\n');

      const extractTranscript = (obj: any): string => {
        if (!obj) return '';
        if (typeof obj === 'string') return obj;

        const candidates = [
          obj.conversation_transcript,
          obj.transcripts,
          obj.transcript,
          obj.messages,
          obj.dialogue,
          obj.turns,
          obj.chat_history,
          obj.history,
          obj.conversation,
          obj.conversation_history,
          obj.data?.messages,
          obj.data?.transcript,
          obj.data?.conversation,
          obj.data?.conversation_transcript,
          obj.session?.messages,
          obj.session?.transcript,
          obj.session?.conversation,
          obj.result?.transcript,
          obj.result?.messages,
          obj.recording_details?.transcript,
          obj.call_details?.transcript,
        ];

        for (const item of candidates) {
          if (Array.isArray(item) && item.length > 0) return formatTurns(item);
          if (typeof item === 'string' && item.trim().length > 0) return item.trim();
        }

        for (const key of ['transcript', 'conversation', 'text', 'summary', 'conversation_transcript']) {
          const val = obj[key];
          if (typeof val === 'string' && val.trim().length > 0) {
            try {
              const parsed = JSON.parse(val);
              if (Array.isArray(parsed) && parsed.length > 0) return formatTurns(parsed);
            } catch {
              // plain string
            }
            return val.trim();
          }
        }

        for (const key of Object.keys(obj)) {
          const val = obj[key];
          if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
            const first = val[0];
            if (first.role || first.speaker || first.content || first.message || first.text) {
              return formatTurns(val);
            }
          }
          if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
            const nested = extractTranscript(val);
            if (nested && nested.length > 10) return nested;
          }
        }

        return '';
      };

      const callSid =
        payload.call_sid ||
        payload.CallSid ||
        payload.session_id ||
        payload.sessionId ||
        payload.call_id ||
        payload.id ||
        `BOT-${Date.now()}`;

      const recordingUrl = findRecordingUrl(payload);
      const rawTranscript = extractTranscript(payload);
      const summaryParts = ['service_type', 'issue_description', 'ward_number', 'pole_id', 'caller_phone', 'caller_number', 'call_status', 'status', 'duration', 'summary']
        .filter((k) => payload[k] != null && String(payload[k]).trim())
        .map((k) => `${k}: ${String(payload[k]).trim()}`);
      const transcriptText =
        rawTranscript ||
        (summaryParts.length > 0 ? `AI Voicebot Session:\n${summaryParts.join('\n')}` : 'Voicebot Call Completed');

      const callerPhone =
        payload.caller_phone ||
        payload.caller_number ||
        payload.phone ||
        payload.From ||
        payload.CallFrom ||
        payload.caller ||
        null;

      const voiceCall = await this.prisma.voiceCall.create({
        data: {
          call_sid: String(callSid),
          audio_url: recordingUrl,
          transcript: transcriptText,
          transcript_english: payload.summary || payload.english_summary || null,
          ai_extracted_json: payload,
          processing_status: 'completed',
          confidence_score: 1.0,
        },
      });

      const interactionId = payload.interaction_id || payload.session_id || payload.id || callSid;
      if (interactionId) {
        await this.prisma.exotelInteraction
          .upsert({
            where: { interaction_id: String(interactionId) },
            create: {
              interaction_id: String(interactionId),
              bot_id: payload.bot_id ? String(payload.bot_id) : null,
              call_sid: String(callSid),
              customer_number: callerPhone ? String(callerPhone) : null,
              bot_name: payload.bot_name || null,
              bot_version: payload.bot_version || payload.version || null,
              started_at: payload.started_at ? new Date(payload.started_at) : new Date(),
              ended_at: payload.ended_at ? new Date(payload.ended_at) : new Date(),
              duration_seconds: payload.duration_seconds || payload.duration || null,
              audio_url: recordingUrl,
              transcript_json: payload.conversation_transcript || payload.messages || payload,
              transcript_text: transcriptText || null,
              status: payload.status || 'completed',
              metadata: payload,
            },
            update: {
              call_sid: String(callSid),
              audio_url: recordingUrl || undefined,
              transcript_text: transcriptText || undefined,
              status: payload.status || 'completed',
              metadata: payload,
            },
          })
          .catch((err) => {
            this.logger.warn(`[BOT-WEBHOOK] ExotelInteraction upsert failed: ${err.message}`);
          });
      }

      if (recordingUrl && callerPhone) {
        const last10Digits = String(callerPhone).replace(/\D/g, '').slice(-10);
        if (last10Digits) {
          const recentComplaint = await this.prisma.complaint.findFirst({
            where: {
              guest_phone: { contains: last10Digits },
              audio_url: null,
            },
            orderBy: { id: 'desc' },
          });

          if (recentComplaint) {
            await this.prisma.complaint.update({
              where: { id: recentComplaint.id },
              data: {
                audio_url: recordingUrl,
                voice_call_id: voiceCall.id,
              },
            });
            this.logger.log(`[BOT-WEBHOOK] Linked recording to Complaint #${recentComplaint.id}`);
          }
        }
      }

      return { success: true };
    } catch (err) {
      this.logger.error(`[BOT-WEBHOOK] Error saving session end: ${(err as Error).message}`);
      return { success: false };
    }
  }
}
