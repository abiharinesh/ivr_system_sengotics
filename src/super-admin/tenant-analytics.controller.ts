import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthorizationGuard } from '../auth/guards/authorization.guard';
import { Authorize } from '../auth/decorators/authorize.decorator';
import { TenantAnalyticsService } from './tenant-analytics.service';

@UseGuards(JwtAuthGuard, AuthorizationGuard)
@Authorize({ platformOnly: true })
@Controller('api/superadmin/analytics/tenants')
export class TenantAnalyticsController {
  constructor(private readonly analytics: TenantAnalyticsService) {}

  @Get('overview')
  overview() {
    return this.analytics.overview();
  }
}
