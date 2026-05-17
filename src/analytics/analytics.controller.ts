import {
  Controller,
  Get,
  Query,
  Request,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AnalyticsDashboardDataDto } from './dto/dashboard-response.dto';
import { companyIdRequired } from '../utils/constant';
import { extractCompanyId } from '../utils/common';

@ApiTags('Analytics')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get analytics dashboard data' })
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiQuery({
    name: 'vesselIds',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("id1,id2"), Multiple params (vesselIds=id1&vesselIds=id2), or JSON string (["id1","id2"])',
  })
  @ApiQuery({
    name: 'fleetIds',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("id1,id2"), Multiple params (fleetIds=id1&fleetIds=id2), or JSON string (["id1","id2"])',
  })
  @ApiQuery({
    name: 'statuses',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("OPEN,CLOSED"), Multiple params (statuses=OPEN&statuses=CLOSED), or JSON string (["OPEN","CLOSED"])',
  })
  @ApiQuery({
    name: 'severities',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("LOW,HIGH"), Multiple params (severities=LOW&severities=HIGH), or JSON string (["LOW","HIGH"])',
  })
  @ApiQuery({
    name: 'categories',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("MAIN_PROPULSION,BRIDGE"), Multiple params, or JSON string',
  })
  @ApiQuery({
    name: 'workflowStatuses',
    required: false,
    type: String,
    description:
      'Supports: Comma-separated ("IN_PROGRESS,FM_APPROVED"), Multiple params, or JSON string',
  })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    type: String,
    description: 'Filter reportedAt >= this date (ISO 8601, e.g. 2025-01-01)',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    type: String,
    description: 'Filter reportedAt <= this date (ISO 8601, e.g. 2025-12-31)',
  })
  @ApiResponse({
    status: 200,
    description: 'Dashboard data retrieved successfully',
    type: AnalyticsDashboardDataDto,
  })
  async getDashboardData(
    @Request() req: any,
    @Query('vesselIds') vesselIds?: string | string[],
    @Query('fleetIds') fleetIds?: string | string[],
    @Query('statuses') statuses?: string | string[],
    @Query('severities') severities?: string | string[],
    @Query('categories') categories?: string | string[],
    @Query('workflowStatuses') workflowStatuses?: string | string[],
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ): Promise<AnalyticsDashboardDataDto> {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.analyticsService.getDashboardData(
      req.user,
      companyId,
      vesselIds,
      fleetIds,
      statuses,
      severities,
      categories,
      workflowStatuses,
      fromDate,
      toDate,
    );
  }
}
