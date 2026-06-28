import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { SentryFilter } from './common/filters/sentry.filter';
import { ApiLoggingInterceptor } from './common/interceptors/api-logging.interceptor';
import { ImpersonationGuard } from './auth/guards/impersonation.guard';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { RoleModule } from './role/role.module';
import { UserModule } from './user/user.module';
import { SuperAdminModule } from './superadmin/superadmin.module';
import { CompanyModule } from './company/company.module';
import { VesselModule } from './vessel/vessel.module';
import { DefectModule } from './defect/defect.module';
import { DefectCommentModule } from './defect-comment/defect-comment.module';
import { DefectAttachmentModule } from './defect-attachment/defect-attachment.module';
import { MailerModule } from '@nestjs-modules/mailer';
import { ConfigModule } from '@nestjs/config';
import { UploadModule } from './upload/upload.module';
import { ChartererModule } from './charterer/charterer.module';

import { TagsModule } from './tags/tags.module';
import { FleetsModule } from './fleets/fleets.module';
import { TemplatesModule } from './templates/templates.module';
import { NotificationModule } from './notification/notification.module';
import { HealthModule } from './health/health.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ApiLoggerModule } from './api-logger/api-logger.module';
import { RequestContextModule } from './common/request-context/request-context.module';
import { PgBossModule } from './pg-boss/pg-boss.module';
import { JobsModule } from './jobs/jobs.module';
import { ReminderModule } from './reminder/reminder.module';
import { VesselAssignmentModule } from './vessel-assignment/vessel-assignment.module';
import { InspectionsModule } from './inspections/inspections.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async () => ({
        transport: {
          host: process.env.EMAIL_HOST,
          port: 465,
          secure: true,
          auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASSWORD,
          },
        },
        tls: {
          secureProtocol: 'TLSv1_method',
        },
      }),
    }),
    AuthModule,
    RoleModule,
    UserModule,
    SuperAdminModule,
    CompanyModule,
    VesselModule,
    DefectModule,
    DefectCommentModule,
    DefectAttachmentModule,
    UploadModule,
    ChartererModule,
    ChartererModule,
    TagsModule,
    FleetsModule,
    TemplatesModule,
    NotificationModule,
    HealthModule,
    AnalyticsModule,
    ApiLoggerModule,
    RequestContextModule,
    PgBossModule,
    JobsModule,
    ReminderModule,
    VesselAssignmentModule,
    InspectionsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: SentryFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ImpersonationGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiLoggingInterceptor,
    },
  ],
})
export class AppModule {}
