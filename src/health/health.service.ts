import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
    constructor(private prisma: PrismaService) { }

    async checkHealth() {
        let database = false;
        try {
            await this.prisma.$queryRaw`SELECT 1`;
            database = true;
        } catch (e) {
            database = false;
        }
        return {
            server: true,
            database: database,
        };
    }
}
