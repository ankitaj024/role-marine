import { Controller, Post, InternalServerErrorException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { DefectNotificationWorker } from './defect-notification.worker';

@ApiTags('Jobs (Internal)')
@Controller('jobs')
export class JobsController {
    constructor(private readonly worker: DefectNotificationWorker) { }

    @Post('trigger-defect-notifications')
    @ApiOperation({ summary: 'Manually trigger the defect notification background job (For Testing)' })
    async triggerDefectNotifications() {
        try {
            // Intentionally exposing private method for manual trigger testing as requested.
            // In production, we'd either remove this, secure it, or expose a public trigger method.
            await (this.worker as any).processDefectNotifications();
            return { success: true, message: 'Job executed successfully' };
        } catch (error) {
            throw new InternalServerErrorException('Failed to execute job manually');
        }
    }
}
