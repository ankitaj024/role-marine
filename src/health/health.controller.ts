import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
    constructor(private readonly healthService: HealthService) { }

    @Get()
    @ApiOperation({ summary: 'Check API and Database health' })
    @ApiResponse({
        status: 200,
        description: 'Health check successful',
        schema: {
            type: 'object',
            properties: {
                server: { type: 'boolean', example: true },
                database: { type: 'boolean', example: true },
            },
        },
    })
    checkHealth() {
        return this.healthService.checkHealth();
    }
}
