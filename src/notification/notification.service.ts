import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNotificationDto } from './dto/create-notification.dto';

@Injectable()
export class NotificationService {
    constructor(private readonly prisma: PrismaService) { }

    async create(createNotificationDto: CreateNotificationDto) {
        return this.prisma.notification.create({
            data: createNotificationDto,
        });
    }

    async findAll(userId: string, page: number = 1, limit: number = 10, isRead?: boolean) {
        const skip = (page - 1) * limit;
        const where: any = { userId };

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
    }

    async markAsRead(id: string, userId: string) {
        // Ensure the notification belongs to the user
        // We can use updateMany to avoid a separate check, or findFirst then update
        // UpdateMany returns a count, which is safer for authorization implicitly
        const result = await this.prisma.notification.updateMany({
            where: { id, userId },
            data: { isRead: true },
        });

        return result;
    }

    async markAllAsRead(userId: string) {
        return this.prisma.notification.updateMany({
            where: { userId, isRead: false },
            data: { isRead: true },
        });
    }

    async remove(id: string, userId: string) {
        return this.prisma.notification.deleteMany({
            where: { id, userId },
        });
    }
}
