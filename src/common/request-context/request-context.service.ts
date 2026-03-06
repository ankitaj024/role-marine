import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';

export interface RequestStore {
    dbQueryTimeMs: number;
    dbQueryCount: number;
}

// Module-level singleton — accessible by PrismaService without NestJS DI
export const requestContextStorage = new AsyncLocalStorage<RequestStore>();

@Injectable()
export class RequestContextService {
    run<T>(fn: () => T): T {
        return requestContextStorage.run({ dbQueryTimeMs: 0, dbQueryCount: 0 }, fn);
    }

    getStore(): RequestStore | undefined {
        return requestContextStorage.getStore();
    }
}
