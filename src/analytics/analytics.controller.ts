import { Controller, Get, Query, Request, UseGuards, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AnalyticsDashboardDataDto } from './dto/dashboard-response.dto';
import { companyIdRequired } from '../utils/constant';

@ApiTags('Analytics')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsController {
    constructor(private readonly analyticsService: AnalyticsService) { }

    @Get('dashboard')
    @ApiOperation({ summary: 'Get analytics dashboard data' })
    @ApiQuery({ name: 'vesselId', required: false, type: String })
    @ApiResponse({ status: 200, description: 'Dashboard data retrieved successfully', type: AnalyticsDashboardDataDto })
    async getDashboardData(
        @Request() req: any,
        @Query('vesselId') vesselId?: string,
    ): Promise<AnalyticsDashboardDataDto> {
        const companyId = req.user?.companyId;
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.analyticsService.getDashboardData(companyId, vesselId);
    }
}
