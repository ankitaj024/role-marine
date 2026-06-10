import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { requestContextStorage } from '../common/request-context/request-context.service';
import {
  RlsUserContext,
  getRoleName,
} from '../common/interfaces/rls-user-context.interface';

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
  get admin() {
    return this._client.admin;
  }
  get company() {
    return this._client.company;
  }
  get charterer() {
    return this._client.charterer;
  }
  get user() {
    return this._client.user;
  }
  get role() {
    return this._client.role;
  }
  get vessel() {
    return this._client.vessel;
  }
  get defect() {
    return this._client.defect;
  }
  get defectComment() {
    return this._client.defectComment;
  }
  get defectAttachment() {
    return this._client.defectAttachment;
  }
  get defectStatusHistory() {
    return this._client.defectStatusHistory;
  }
  get tag() {
    return this._client.tag;
  }
  get fleet() {
    return this._client.fleet;
  }
  get notification() {
    return this._client.notification;
  }
  get apiLog() {
    return this._client.apiLog;
  }
  get inspectionTemplate() {
    return this._client.inspectionTemplate;
  }
  get templateSection() {
    return this._client.templateSection;
  }
  get templateSubsection() {
    return this._client.templateSubsection;
  }
  get templateQuestion() {
    return this._client.templateQuestion;
  }
  get userReminder() {
    return this._client.userReminder;
  }
  get vesselAssignment() {
    return this._client.vesselAssignment;
  }
  get vesselAssignmentHistory() {
    return this._client.vesselAssignmentHistory;
  }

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

  $executeRawUnsafe(...args: any[]): Promise<any> {
    return (this._client as any).$executeRawUnsafe(...args);
  }

  /**
   * Execute Prisma queries within a PostgreSQL RLS (Row-Level Security) context.
   *
   * This wraps the callback in an interactive transaction and sets PostgreSQL
   * session variables (`app.current_user_id`, `app.current_role`,
   * `app.current_company_id`, `app.current_vessel_ids`) using `set_config`
   * with `is_local = true`, ensuring the variables are scoped to this
   * transaction only and cannot leak to other requests via the connection pool.
   *
   * It also downgrades the session to the `app_user` role via `SET LOCAL ROLE`
   * so that RLS policies are enforced even if the connection owner has BYPASSRLS.
   *
   * @param user - The authenticated user context (req.user from JwtAuthGuard)
   * @param callback - Receives the transaction client (tx); use `tx` for ALL
   *                   queries inside — do NOT use `this.prisma.*` inside here.
   * @returns The result of the callback
   *
   * @example
   * ```typescript
   * return this.prisma.withRLS(user, (tx) =>
   *   tx.vessel.findMany({ orderBy: { createdAt: 'desc' } })
   * );
   * ```
   */
  async withRLS<T>(
    user: RlsUserContext,
    callback: (
      tx: Omit<
        PrismaClient,
        | '$connect'
        | '$disconnect'
        | '$on'
        | '$transaction'
        | '$use'
        | '$extends'
      >,
    ) => Promise<T>,
  ): Promise<T> {
    const roleName = getRoleName(user);
    const companyId = user.companyId || '';
    const vesselIds = (user.vesselIds || []).join(',');

    return (this._client.$transaction as any)(
      async (tx: any) => {
        // Downgrade from owner to app_user so RLS policies are enforced.
        // SET LOCAL ROLE is scoped to this transaction — auto-reverts on commit/rollback.
        await tx.$executeRawUnsafe(`SET LOCAL ROLE app_user`);

        // Set all session variables in a single round-trip (is_local = true
        // ensures they revert automatically when the transaction ends).
        await tx.$executeRawUnsafe(
          `SELECT
                    set_config('app.current_user_id',    $1, true),
                    set_config('app.current_role',        $2, true),
                    set_config('app.current_company_id',  $3, true),
                    set_config('app.current_vessel_ids',  $4, true)`,
          user.id,
          roleName,
          companyId,
          vesselIds,
        );

        return callback(tx);
      },
      {
        maxWait: 10000, // ms to wait for a connection from the pool
        timeout: 30000, // ms for the entire transaction (increased to prevent timeouts)
      },
    );
  }

  async onModuleInit() {
    await this._client.$connect();
  }

  async onModuleDestroy() {
    await this._client.$disconnect();
  }
}
