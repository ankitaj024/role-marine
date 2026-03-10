import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationModule } from '../notification/notification.module';
import { DefectNotificationWorker } from './defect-notification.worker';
import { JobsController } from './jobs.controller';

@Module({
    imports: [PrismaModule, NotificationModule],
    controllers: [JobsController],
    providers: [DefectNotificationWorker],
})
export class JobsModule { }
