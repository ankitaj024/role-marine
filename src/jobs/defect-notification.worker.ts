import { Injectable, OnModuleInit, Inject, Logger } from '@nestjs/common';
import * as PgBoss from 'pg-boss';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { cleanDefectNumber } from '../utils/common';

@Injectable()
export class DefectNotificationWorker implements OnModuleInit {
  private readonly logger = new Logger(DefectNotificationWorker.name);
  private readonly QUEUE_NAME = 'defect-notifications';

  constructor(
    @Inject('PG_BOSS') private readonly boss: PgBoss,
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  async onModuleInit() {
    // 0. Ensure the queue exists before scheduling or listening
    await this.boss.createQueue(this.QUEUE_NAME);
    this.logger.log(`Ensured queue exists: ${this.QUEUE_NAME}`);

    // 1. Register the cron schedule to push a job every day at midnight server time.
    // '0 0 * * *' = everyday at 12:00 AM
    await this.boss.schedule(this.QUEUE_NAME, '0 0 * * *', null, {
      tz: 'Asia/Kolkata', // Specify timezone if needed or remove
    });
    this.logger.log(`Scheduled cron job for queue: ${this.QUEUE_NAME}`);

    // 2. Start workers to process jobs from this queue
    await this.boss.work(this.QUEUE_NAME, async (job) => {
      await this.processDefectNotifications();
    });
    this.logger.log(`Worker attached to queue: ${this.QUEUE_NAME}`);
  }

  private async processDefectNotifications() {
    this.logger.log('Started processing defect notifications job...');
    try {
      // Find open/in-progress defects that have a targetCloseDate and are assigned to someone
      const defects = await this.prisma.defect.findMany({
        where: {
          status: {
            notIn: ['CLOSED', 'CANCELLED', 'DEFERRED'], // Exclude closed logic
          },
          targetCloseDate: {
            not: null,
          },
          assignedToId: {
            not: null,
          },
          isDeleted: false,
        },
        include: {
          vessel: true, // we might want vessel name for better notification context
        },
      });

      this.logger.log(`Found ${defects.length} active defects to evaluate.`);

      const today = new Date();
      // Normalize today to start of day for accurate day differencing
      today.setHours(0, 0, 0, 0);

      let notificationsSent = 0;

      for (const defect of defects) {
        if (!defect.targetCloseDate || !defect.assignedToId) continue;

        const cleanDefectNo = cleanDefectNumber(defect.defectNumber);
        const targetDate = new Date(defect.targetCloseDate);
        targetDate.setHours(0, 0, 0, 0);

        // Calculate difference in days (Target - Today)
        const diffTime = targetDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        let shouldNotify = false;
        let notificationMessage = '';
        let notificationTitle = '';

        // Query any user-specific reminders for this user
        const userReminders = await this.prisma.userReminder.findMany({
          where: {
            userId: defect.assignedToId,
            isEnabled: true,
          },
        });

        if (userReminders.length > 0) {
          // Evaluate dynamic user-configured reminder rules
          for (const reminder of userReminders) {
            if (reminder.type === 'defect_overdue') {
              if (diffDays === reminder.leadDays) {
                shouldNotify = true;
                notificationTitle = `Defect ${cleanDefectNo} is due in ${reminder.leadDays} days`;
                notificationMessage = `Reminder Alert ("${reminder.label || 'Overdue Alert'}"): The defect "${defect.title}" on ${
                  defect.vessel?.vesselName || 'vessel'
                } is due in ${reminder.leadDays} days (${targetDate.toLocaleDateString()}). [Channel: ${reminder.channel}]`;
                break;
              } else if (diffDays < 0 && Math.abs(diffDays) === reminder.leadDays) {
                shouldNotify = true;
                notificationTitle = `OVERDUE: Defect ${cleanDefectNo} by ${Math.abs(diffDays)} days`;
                notificationMessage = `Reminder Alert ("${reminder.label || 'Overdue Alert'}"): The defect "${defect.title}" on ${
                  defect.vessel?.vesselName || 'vessel'
                } has been overdue for ${Math.abs(diffDays)} days. [Channel: ${reminder.channel}]`;
                break;
              }
            }
          }
        } else {
          // Fall back to default system-wide reminder intervals
          if (diffDays === 15) {
            shouldNotify = true;
            notificationTitle = `Defect ${cleanDefectNo} is due in 15 days`;
            notificationMessage = `The defect "${defect.title}" on ${
              defect.vessel?.vesselName || 'vessel'
            } is approaching its closing target date (${targetDate.toLocaleDateString()}). Please check the status.`;
          } else if (diffDays === 3) {
            shouldNotify = true;
            notificationTitle = `URGENT: Defect ${cleanDefectNo} is due in 3 days!`;
            notificationMessage = `The defect "${defect.title}" on ${
              defect.vessel?.vesselName || 'vessel'
            } has only 3 days left until its target close date (${targetDate.toLocaleDateString()}). Please prioritize this.`;
          } else if (diffDays < 0 && Math.abs(diffDays) % 10 === 0) {
            shouldNotify = true;
            const overdueDays = Math.abs(diffDays);
            notificationTitle = `OVERDUE: Defect ${cleanDefectNo} by ${overdueDays} days`;
            notificationMessage = `The target close date for defect "${
              defect.title
            }" on ${
              defect.vessel?.vesselName || 'vessel'
            } has passed by ${overdueDays} days. Immediate action is required.`;
          }
        }

        if (shouldNotify) {
          await this.notificationService.create({
            userId: defect.assignedToId,
            companyId: defect.companyId,
            title: notificationTitle,
            message: notificationMessage,
            type: 'DEFECT_DEADLINE_WARNING',
            // optional metadata if needed
          } as any); // using any for dto bypass if strict

          this.logger.log(
            `Sent notification for defect ${cleanDefectNo} to user ${defect.assignedToId} (diffDays: ${diffDays})`,
          );
          notificationsSent++;
        }
      }

      this.logger.log(
        `Finished processing defect notifications. Sent ${notificationsSent} notifications.`,
      );
    } catch (error) {
      this.logger.error('Error processing defect notifications', error);
      throw error; // Let PgBoss know the job failed so it can handle retries if configured
    }
  }
}
