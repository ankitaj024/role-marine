import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { EmailService } from '../email/email.service';
import { errorResponse, response } from '../utils/common';
import { internalServerError, notificationFoundSuccessfully } from '../utils/constant';

@Injectable()
export class NotificationService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly emailService: EmailService
    ) { }

    async create(createNotificationDto: CreateNotificationDto) {
        const notification = await this.prisma.notification.create({
            data: createNotificationDto as any,
        });

        // Send email notification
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
            // Don't fail the request if email fails
        }

        return notification;
    }

    async findAll(userId: string, page: number = 1, limit: number = 10, isRead?: boolean, companyId?: string) {
        const skip = (page - 1) * limit;
        const where: any = { userId };

        if (companyId) {
            where.companyId = companyId;
        }

        if (isRead !== undefined) {
            where.isRead = isRead;
        }

        const [data, total] = await Promise.all([
            this.prisma.notification.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.notification.count({ where }),
        ]);

        // Count unread
        const unreadCount = await this.prisma.notification.count({
            where: { userId, isRead: false },
        });

        return response(HttpStatus.OK, notificationFoundSuccessfully, {
            notifications: data,
            meta: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                unreadCount,
            },
        });
    }

    async markAsRead(id: string, userId: string, companyId?: string) {
        // Ensure the notification belongs to the user
        // We can use updateMany to avoid a separate check, or findFirst then update
        // UpdateMany returns a count, which is safer for authorization implicitly
        const result = await this.prisma.notification.updateMany({
            where: { id, userId, companyId },
            data: { isRead: true },
        });

        return result;
    }

    async markAllAsRead(userId: string, companyId?: string) {
        return this.prisma.notification.updateMany({
            where: { userId, isRead: false, companyId },
            data: { isRead: true },
        });
    }

    async remove(id: string, userId: string, companyId?: string) {
        return this.prisma.notification.deleteMany({
            where: { id, userId, companyId },
        });
    }
}
