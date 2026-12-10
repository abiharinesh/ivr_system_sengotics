import { Controller, Get, NotFoundException, Param, ParseIntPipe, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Endpoints for the AI Voice Agent hub (`/api/ivr-operations/*`):
 * - `GET /api/ivr-operations/summary`
 * - `GET /api/ivr-operations/voice-calls`
 * - `GET /api/ivr-operations/voice-calls/:id`
 * - `GET /api/ivr-operations/calls`
 */
@UseGuards(JwtAuthGuard)
@Controller('api/ivr-operations')
export class IvrOperationsController {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveScopedOrgUnitId(user: any): Promise<number | null> {
    const isSuperAdmin =
      user?.role?.toLowerCase() === 'super_admin' ||
      user?.user_type?.toUpperCase() === 'PLATFORM_ADMIN';
    if (isSuperAdmin) return null;

    if (user?.org_unit_id) return Number(user.org_unit_id);
    if (user?.id) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { primary_org_unit_id: true },
      });
      return dbUser?.primary_org_unit_id ?? null;
    }
    return null;
  }

  @Get('summary')
  async getSummary(@Req() req: any) {
    const orgUnitId = await this.resolveScopedOrgUnitId(req.user);
    const complaintScope = orgUnitId ? { complaints: { some: { org_unit_id: orgUnitId } } } : {};
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    const [
      totalCalls,
      callsLast30Days,
      complaintsRaised,
      failedProcessing,
      transcribed,
      confidenceAgg,
    ] = await Promise.all([
      this.prisma.voiceCall.count({ where: complaintScope }),
      this.prisma.voiceCall.count({
        where: { ...complaintScope, created_at: { gte: thirtyDaysAgo } },
      }),
      this.prisma.voiceCall.count({
        where: { ...complaintScope, complaints: { some: orgUnitId ? { org_unit_id: orgUnitId } : {} } },
      }),
      this.prisma.voiceCall.count({
        where: { ...complaintScope, processing_status: { in: ['failed', 'manual_review'] } },
      }),
      this.prisma.voiceCall.count({
        where: { ...complaintScope, transcript: { not: null } },
      }),
      this.prisma.voiceCall.aggregate({
        where: { ...complaintScope, confidence_score: { not: null } },
        _avg: { confidence_score: true },
      }),
    ]);

    const containmentPct =
      totalCalls > 0 ? Math.round(((totalCalls - failedProcessing) / totalCalls) * 100) : 0;

    return {
      total_calls: totalCalls,
      calls_last_30_days: callsLast30Days,
      complaints_raised: complaintsRaised,
      containment_pct: containmentPct,
      failed_processing: failedProcessing,
      transcribed,
      avg_confidence: confidenceAgg._avg.confidence_score ?? null,
    };
  }

  @Get('voice-calls')
  async listVoiceCalls(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('take') take?: string,
  ) {
    const orgUnitId = await this.resolveScopedOrgUnitId(req.user);
    const limit = Math.min(Math.max(Number(take) || 50, 1), 200);

    const calls = await this.prisma.voiceCall.findMany({
      where: {
        ...(orgUnitId ? { complaints: { some: { org_unit_id: orgUnitId } } } : {}),
        ...(status ? { processing_status: status } : {}),
        ...(search?.trim()
          ? {
              OR: [
                { call_sid: { contains: search.trim(), mode: 'insensitive' } },
                { transcript: { contains: search.trim(), mode: 'insensitive' } },
                { transcript_english: { contains: search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { created_at: 'desc' },
      take: limit,
      select: {
        id: true,
        call_sid: true,
        audio_url: true,
        transcript: true,
        transcript_english: true,
        processing_status: true,
        confidence_score: true,
        attempt_number: true,
        created_at: true,
        complaints: {
          select: {
            id: true,
            status: true,
            complaint_type: true,
            description: true,
            urgency_level: true,
            org_unit: { select: { id: true, name: true, tenant_id: true } },
            ward: { select: { ward_number: true, name_en: true } },
          },
          take: 3,
        },
      },
    });

    const sids = calls.map((c) => c.call_sid).filter((s): s is string => Boolean(s));
    const [ivrCalls, exotelInteractions] = await Promise.all([
      sids.length
        ? this.prisma.ivrCall.findMany({
            where: { call_sid: { in: sids } },
            select: {
              call_sid: true,
              caller_number: true,
              call_to: true,
              call_start_time: true,
              tenant_id: true,
            },
          })
        : Promise.resolve([]),
      sids.length
        ? this.prisma.exotelInteraction.findMany({
            where: { call_sid: { in: sids } },
            select: {
              call_sid: true,
              customer_number: true,
              audio_url: true,
              transcript_text: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const ivrBySid = new Map<string, (typeof ivrCalls)[number]>();
    for (const i of ivrCalls) {
      if (i.call_sid) ivrBySid.set(i.call_sid, i);
    }
    const exotelBySid = new Map<string, (typeof exotelInteractions)[number]>();
    for (const e of exotelInteractions) {
      if (e.call_sid) exotelBySid.set(e.call_sid, e);
    }

    return calls.map((c) => {
      const ivrMeta = c.call_sid ? ivrBySid.get(c.call_sid) : undefined;
      const exotelMeta = c.call_sid ? exotelBySid.get(c.call_sid) : undefined;
      const complaint = c.complaints[0] ?? null;

      return {
        id: c.id,
        call_sid: c.call_sid,
        caller_number: ivrMeta?.caller_number ?? exotelMeta?.customer_number ?? null,
        call_to: ivrMeta?.call_to ?? null,
        started_at: (ivrMeta?.call_start_time ?? c.created_at).toISOString(),
        audio_url: c.audio_url || exotelMeta?.audio_url || null,
        transcript: c.transcript || exotelMeta?.transcript_text || null,
        transcript_english: c.transcript_english ?? null,
        status: c.processing_status ?? 'unknown',
        confidence: c.confidence_score ?? null,
        attempt: c.attempt_number ?? 1,
        complaint_id: complaint?.id ?? null,
        complaint_status: complaint?.status ?? null,
        complaint_category: complaint?.complaint_type ?? null,
        complaint_description: complaint?.description ?? null,
        urgency: complaint?.urgency_level ?? null,
        org_unit_id: complaint?.org_unit?.id ?? null,
        org_unit_name: complaint?.org_unit?.name ?? null,
        ward_number: complaint?.ward?.ward_number ?? null,
        ward_name: complaint?.ward?.name_en ?? null,
        tenant_id: complaint?.org_unit?.tenant_id ?? ivrMeta?.tenant_id ?? null,
      };
    });
  }

  @Get('voice-calls/:id')
  async getVoiceCallDetail(@Param('id', ParseIntPipe) id: number) {
    const call = await this.prisma.voiceCall.findUnique({
      where: { id },
      include: {
        complaints: {
          include: {
            org_unit: { select: { id: true, name: true, branch_code: true } },
            ward: { select: { ward_number: true, name_en: true } },
          },
        },
      },
    });
    if (!call) throw new NotFoundException(`Voice call #${id} not found`);
    return call;
  }

  @Get('calls')
  async listIvrCalls(@Req() req: any, @Query('search') search?: string) {
    const orgUnitId = await this.resolveScopedOrgUnitId(req.user);

    let scopedTenantId: string | null = null;
    if (orgUnitId) {
      const unit = await this.prisma.orgUnit.findUnique({
        where: { id: orgUnitId },
        select: { tenant_id: true },
      });
      scopedTenantId = unit?.tenant_id ?? null;
    }

    const rows = await this.prisma.ivrCall.findMany({
      where: {
        ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}),
        ...(search?.trim()
          ? {
              OR: [
                { call_sid: { contains: search.trim(), mode: 'insensitive' } },
                { caller_number: { contains: search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { call_start_time: 'desc' },
      take: 100,
    });

    const sids = rows.map((r) => r.call_sid).filter(Boolean);
    const voiceCalls = sids.length
      ? await this.prisma.voiceCall.findMany({
          where: { call_sid: { in: sids } },
          select: {
            call_sid: true,
            processing_status: true,
            complaints: { select: { id: true }, take: 1 },
          },
        })
      : [];

    const vcBySid = new Map<string, (typeof voiceCalls)[number]>();
    for (const v of voiceCalls) {
      if (v.call_sid) vcBySid.set(v.call_sid, v);
    }

    return rows.map((r) => {
      const vc = vcBySid.get(r.call_sid);
      const complaintId = vc?.complaints[0]?.id ?? null;
      const durationSeconds =
        r.call_start_time && r.call_end_time
          ? Math.max(0, Math.round((r.call_end_time.getTime() - r.call_start_time.getTime()) / 1000))
          : null;

      return {
        call_sid: r.call_sid,
        caller_number: r.caller_number,
        call_to: r.call_to,
        started_at: r.call_start_time?.toISOString() ?? r.created_at.toISOString(),
        duration_seconds: durationSeconds,
        service_selected: r.service_selected,
        selections: r.service_selected ? ['selected'] : [],
        poll_entered: r.poll_entered,
        final_status: r.final_call_status,
        complaint_created: complaintId != null,
        complaint_id: complaintId,
        phase1_status: r.final_call_status,
        phase2_status: vc?.processing_status ?? null,
        last_error: r.final_call_status === 'failed' ? 'IVR flow failed' : null,
      };
    });
  }
}
