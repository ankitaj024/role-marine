import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { EmailService } from '../email/email.service';
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class NotificationService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly emailService: EmailService
    ) { }

    // NOTE: create() is intentionally NOT wrapped in withRLS.
    // Notifications are created by the system on behalf of other users
    // (e.g. assigning a defect to user B). The RLS WITH CHECK policy for
    // notifications requires userId = current_user_id, which would reject
    // writes for a different recipient. This method runs as the DB owner
    // (BYPASSRLS) so it can insert for any userId.
    async create(createNotificationDto: CreateNotificationDto) {
        const notification = await this.prisma.notification.create({
            data: createNotificationDto as any,
        });

        try {
            const user = await this.prisma.user.findUnique({
                where: { id: createNotificationDto.userId },
                select: { email: true }
            });

            if (user && user.email) {
                this.emailService.sendNotificationEmail(
                    user.email,
                    createNotificationDto.title,
                    createNotificationDto.message
                );
            }
        } catch (error) {
            console.error('Failed to send notification email:', error);
        }

        return notification;
    }

    async findAll(user: RlsUserContext, userId: string, page: number = 1, limit: number = 10, isRead?: boolean, companyId?: string) {
        const skip = (page - 1) * limit;

        return this.prisma.withRLS(user, async (tx) => {
            const where: any = { userId };

            if (companyId) {
                where.companyId = companyId;
            }

            if (isRead !== undefined) {
                where.isRead = isRead;
            }

            const [data, total] = await Promise.all([
                tx.notification.findMany({
                    where,
                    skip,
                    take: limit,
                    orderBy: { createdAt: 'desc' },
                }),
                tx.notification.count({ where }),
            ]);

            const unreadCount = await tx.notification.count({
                where: { userId, isRead: false },
            });

            return {
                data,
                meta: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    unreadCount,
                },
            };
        });
    }

    async markAsRead(user: RlsUserContext, id: string, userId: string, companyId?: string) {
        return this.prisma.withRLS(user, async (tx) => {
            return tx.notification.updateMany({
                where: { id, userId, companyId },
                data: { isRead: true },
            });
        });
    }

    async markAllAsRead(user: RlsUserContext, userId: string, companyId?: string) {
        return this.prisma.withRLS(user, async (tx) => {
            return tx.notification.updateMany({
                where: { userId, isRead: false, companyId },
                data: { isRead: true },
            });
        });
    }

    async remove(user: RlsUserContext, id: string, userId: string, companyId?: string) {
        return this.prisma.withRLS(user, async (tx) => {
            return tx.notification.deleteMany({
                where: { id, userId, companyId },
            });
        });
    }
}
