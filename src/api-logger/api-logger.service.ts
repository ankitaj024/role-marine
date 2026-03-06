import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class ApiLoggerService {
    private readonly logger = new Logger(ApiLoggerService.name);

    constructor(private readonly prisma: PrismaService) { }

    /**
     * Asynchronously saves an API log to the database.
     * Fire-and-forget mechanism to prevent blocking the response cycle.
     */
    async createLog(data: {
        method: string;
        endpoint: string;
        statusCode: number;
        durationMs: number;
        dbQueryTimeMs?: number;
        dbQueryCount?: number;
        userId?: string;
        companyId?: string;
        userAgent?: string;
        requestBody?: any;
        responseBody?: any;
        errorMessage?: string;
    }): Promise<void> {
        try {
            const sanitizedReqBody = this.sanitizeData(data.requestBody);
            const sanitizedResBody = this.sanitizeData(data.responseBody);

            await this.prisma.apiLog.create({
                data: {
                    method: data.method,
                    endpoint: data.endpoint,
                    statusCode: data.statusCode,
                    durationMs: data.durationMs,
                    dbQueryTimeMs: data.dbQueryTimeMs ?? 0,
                    dbQueryCount: data.dbQueryCount ?? 0,
                    userId: data.userId,
                    companyId: data.companyId,
                    userAgent: data.userAgent,
                    requestBody: sanitizedReqBody ? (sanitizedReqBody as Prisma.InputJsonValue) : Prisma.JsonNull,
                    responseBody: sanitizedResBody ? (sanitizedResBody as Prisma.InputJsonValue) : Prisma.JsonNull,
                    errorMessage: data.errorMessage,
                },
            });
        } catch (error) {
            this.logger.error('Failed to save API log to database', error);
        }
    }

    /**
     * Basic sanitizer to remove sensitive fields
     */
    private sanitizeData(data: any): any {
        if (!data || typeof data !== 'object') {
            return data;
        }

        const sensitiveKeys = ['password', 'token', 'refreshtoken', 'otp'];
        const seen = new WeakSet();

        try {
            const stringified = JSON.stringify(data, (key, value) => {
                if (typeof value === 'object' && value !== null) {
                    if (seen.has(value)) {
                        return '[Circular]';
                    }
                    seen.add(value);
                }

                if (sensitiveKeys.includes(key.toLowerCase())) {
                    return '***REDACTED***';
                }

                return value;
            });

            return JSON.parse(stringified);
        } catch (error) {
            this.logger.warn('Failed to sanitize object fully, using fallback identifier.');
            return { message: '[Complex Object - Not Logged]' };
        }
    }
}
