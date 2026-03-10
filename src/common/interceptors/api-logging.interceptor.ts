import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
    HttpException,
    HttpStatus,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { ApiLoggerService } from '../../api-logger/api-logger.service';
import { RequestContextService } from '../request-context/request-context.service';

@Injectable()
export class ApiLoggingInterceptor implements NestInterceptor {
    constructor(
        private readonly apiLoggerService: ApiLoggerService,
        private readonly requestContextService: RequestContextService,
    ) {}

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const httpContext = context.switchToHttp();
        const request = httpContext.getRequest();
        const response = httpContext.getResponse();

        const { method, originalUrl, body } = request;
        const userAgent = request.get('user-agent') || '';

        // SUPER-ADMIN ids live in the `admin` table, not the `user` table.
        // Setting userId for an admin would violate the apiLog→user FK constraint.
        const isAdmin = request.user?.userType === 'admin';
        const userId = isAdmin ? null : (request.user?.id || null);
        const companyId = request.user?.companyId || null;

        const startTime = Date.now();

        // Wrap the entire request in a fresh ALS context so all Prisma queries
        // within this request accumulate into the same store
        return new Observable((subscriber) => {
            this.requestContextService.run(() => {
                next.handle().pipe(
                    tap((resBody) => {
                        const durationMs = Date.now() - startTime;
                        const store = this.requestContextService.getStore();
                        const statusCode = response.statusCode;

                        // When a controller uses @Res() the interceptor receives the raw
                        // Express ServerResponse object instead of the JSON body.
                        // Detect this by checking the constructor name and skip it.
                        const ctorName = resBody?.constructor?.name;
                        const safeResBody =
                            ctorName === 'ServerResponse' || ctorName === 'OutgoingMessage' || resBody?.socket !== undefined
                                ? null
                                : resBody;

                        this.apiLoggerService.createLog({
                            method,
                            endpoint: originalUrl,
                            statusCode,
                            durationMs,
                            dbQueryTimeMs: store?.dbQueryTimeMs ?? 0,
                            dbQueryCount: store?.dbQueryCount ?? 0,
                            userId,
                            companyId,
                            userAgent,
                            requestBody: body,
                            responseBody: safeResBody,
                        });
                    }),
                    catchError((error) => {
                        const durationMs = Date.now() - startTime;
                        const store = this.requestContextService.getStore();

                        let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
                        let errorMessage = 'Internal Server Error';

                        if (error instanceof HttpException) {
                            statusCode = error.getStatus();
                            const errorResponse = error.getResponse();
                            errorMessage =
                                typeof errorResponse === 'string'
                                    ? errorResponse
                                    : JSON.stringify(errorResponse);
                        } else if (error instanceof Error) {
                            errorMessage = error.message;
                        }

                        this.apiLoggerService.createLog({
                            method,
                            endpoint: originalUrl,
                            statusCode,
                            durationMs,
                            dbQueryTimeMs: store?.dbQueryTimeMs ?? 0,
                            dbQueryCount: store?.dbQueryCount ?? 0,
                            userId,
                            companyId,
                            userAgent,
                            requestBody: body,
                            errorMessage,
                        });

                        return throwError(() => error);
                    }),
                ).subscribe(subscriber);
            });
        });
    }
}
