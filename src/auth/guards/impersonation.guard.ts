import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { impersonationNotAllowed } from '../../utils/constant';

@Injectable()
export class ImpersonationGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    let isImpersonation = request.user?.isImpersonation;

    // If request.user is not yet populated (e.g. global guard running before JwtAuthGuard)
    if (isImpersonation === undefined) {
      const authHeader = request.headers.authorization;
      if (
        authHeader &&
        typeof authHeader === 'string' &&
        authHeader.startsWith('Bearer ')
      ) {
        const token = authHeader.split(' ')[1];
        try {
          const secret = this.configService.get<string>('JWT_SECRET');
          const decoded: any = jwt.decode(token); // Use decode first to be fast, or verify
          // We can use verify if we want to be sure, but decode is enough to check the flag
          // because if the token is tampered, JwtAuthGuard will reject it anyway.
          isImpersonation = !!decoded?.isImpersonation;
        } catch (e) {
          isImpersonation = false;
        }
      }
    }

    if (isImpersonation) {
      const method = request.method;
      const blockedMethods = ['PATCH', 'PUT', 'DELETE'];
      if (blockedMethods.includes(method)) {
        throw new ForbiddenException(impersonationNotAllowed);
      }
    }

    return true;
  }
}
