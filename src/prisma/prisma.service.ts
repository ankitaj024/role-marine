import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { requestContextStorage } from '../common/request-context/request-context.service';

// $extends is the Prisma v5/v6 replacement for the removed $use middleware.
// It wraps every query inside the same Promise chain as the caller, so
// AsyncLocalStorage context is correctly inherited — unlike $on('query')
// which fires via a NAPI callback in a detached async context.
function createExtendedClient() {
    return new PrismaClient().$extends({
        query: {
            $allModels: {
                async $allOperations({
                    args,
                    query,
                }: {
                    args: any;
                    query: (args: any) => Promise<any>;
                }) {
                    const start = Date.now();
                    const result = await query(args);
                    const elapsed = Date.now() - start;

                    const store = requestContextStorage.getStore();
                    if (store) {
                        store.dbQueryTimeMs += elapsed;
                        store.dbQueryCount += 1;
                    }

                    return result;
                },
            },
        },
    });
}

type ExtendedPrismaClient = ReturnType<typeof createExtendedClient>;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
    private readonly _client: ExtendedPrismaClient;

    constructor() {
        this._client = createExtendedClient();
    }

    // ── Model accessors (one per model in prisma/schema.prisma) ──────────────
    get admin() { return this._client.admin; }
    get company() { return this._client.company; }
    get charterer() { return this._client.charterer; }
    get user() { return this._client.user; }
    get role() { return this._client.role; }
    get vessel() { return this._client.vessel; }
    get defect() { return this._client.defect; }
    get defectComment() { return this._client.defectComment; }
    get defectAttachment() { return this._client.defectAttachment; }
    get defectStatusHistory() { return this._client.defectStatusHistory; }
    get tag() { return this._client.tag; }
    get fleet() { return this._client.fleet; }
    get notification() { return this._client.notification; }
    get apiLog() { return this._client.apiLog; }

    // ── PrismaClient utility methods ─────────────────────────────────────────
    $transaction(...args: any[]): Promise<any> {
        return (this._client.$transaction as any)(...args);
    }

    $queryRaw(...args: any[]): Promise<any> {
        return (this._client as any).$queryRaw(...args);
    }

    $executeRaw(...args: any[]): Promise<any> {
        return (this._client as any).$executeRaw(...args);
    }

    async onModuleInit() {
        await this._client.$connect();
    }

    async onModuleDestroy() {
        await this._client.$disconnect();
    }
}
