import { ImpersonationGuard } from './impersonation.guard';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

describe('ImpersonationGuard', () => {
  let guard: ImpersonationGuard;
  let mockConfigService: any;

  beforeEach(() => {
    mockConfigService = {
      get: jest.fn().mockReturnValue('supersecretkey123'),
    };
    guard = new ImpersonationGuard(mockConfigService);
  });

  const mockExecutionContext = (
    user: any,
    method: string,
    authHeader?: string,
  ): Partial<ExecutionContext> =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          user,
          method,
          headers: {
            authorization: authHeader,
          },
        }),
      }),
    } as any);

  it('should block PATCH requests when isImpersonation is in request.user', () => {
    const context = mockExecutionContext({ isImpersonation: true }, 'PATCH');
    expect(() => guard.canActivate(context as ExecutionContext)).toThrow(
      new ForbiddenException(
        'Impersonate you are not allowed to execute this work',
      ),
    );
  });

  it('should block PATCH requests by manually decoding token when request.user is missing', () => {
    const token = jwt.sign({ isImpersonation: true }, 'supersecretkey123');
    const context = mockExecutionContext(undefined, 'PATCH', `Bearer ${token}`);

    expect(() => guard.canActivate(context as ExecutionContext)).toThrow(
      new ForbiddenException(
        'Impersonate you are not allowed to execute this work',
      ),
    );
  });

  it('should allow GET requests even for impersonated users', () => {
    const token = jwt.sign({ isImpersonation: true }, 'supersecretkey123');
    const context = mockExecutionContext(undefined, 'GET', `Bearer ${token}`);

    expect(guard.canActivate(context as ExecutionContext)).toBe(true);
  });

  it('should allow all requests for regular users (no flag)', () => {
    const token = jwt.sign({ isImpersonation: false }, 'supersecretkey123');
    const context = mockExecutionContext(
      undefined,
      'DELETE',
      `Bearer ${token}`,
    );

    expect(guard.canActivate(context as ExecutionContext)).toBe(true);
  });
});
