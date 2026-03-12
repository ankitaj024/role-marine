import { Module, Global, OnModuleInit, OnModuleDestroy, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as PgBoss from 'pg-boss';

@Global()
@Module({
    providers: [
        {
            provide: 'PG_BOSS',
            useFactory: async (configService: ConfigService) => {
                const logger = new Logger('PgBoss');
                const databaseUrl = configService.get<string>('DATABASE_URL');

                if (!databaseUrl) {
                    throw new Error('DATABASE_URL is not defined');
                }

                const boss = new PgBoss(databaseUrl);

                boss.on('error', error => logger.error(`[PG-BOSS ERROR] ${error.message}`, error.stack));

                await boss.start();
                logger.log('PgBoss started successfully');

                return boss;
            },
            inject: [ConfigService],
        },
    ],
    exports: ['PG_BOSS'],
})
export class PgBossModule implements OnModuleInit, OnModuleDestroy {
    constructor(@Inject('PG_BOSS') private readonly boss: PgBoss) { }

    onModuleInit() {
        // Logic for worker attachment can be kept separated
    }

    async onModuleDestroy() {
        await this.boss.stop();
    }
}
