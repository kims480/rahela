import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
  SetMetadata, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { CacheService } from './cache.service';

export interface AuthUser {
  sub: string;
  role: Role;
  companyId: string | null;
  name: string;
  /** Sign-in session (refresh-token family), for sign-out. */
  sid?: string;
  /** Staff who must add an authenticator first: only the setup routes are open. */
  enroll?: boolean;
}

export const ROLES_KEY = 'roles';
export const PUBLIC_KEY = 'public';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
export const Public = () => SetMetadata(PUBLIC_KEY, true);
export const ENROLL_KEY = 'allowEnroll';
/** Open to a staff session that still has to add an authenticator (setup, profile, sign-out). */
export const AllowEnroll = () => SetMetadata(ENROLL_KEY, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);

/** Global guard: every route needs a valid JWT unless marked @Public(); @Roles narrows further. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private reflector: Reflector, private cache: CacheService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException();
    let user: AuthUser & { iat?: number; ims?: number; mfa?: string };
    try {
      user = this.jwt.verify(header.slice(7));
    } catch {
      throw new UnauthorizedException();
    }
    if (user.mfa) throw new UnauthorizedException(); // a second-step challenge is not a session
    // Signed out (this device, or everywhere) within the token's 15 minutes.
    if (user.sid && (await this.cache.get(`rv:${user.sid}`))) throw new UnauthorizedException('Signed out');
    const allOut = await this.cache.get<number>(`rvu:${user.sub}`);
    if (allOut && (user.ims ?? (user.iat ?? 0) * 1000) < allOut) throw new UnauthorizedException('Signed out');
    req.user = user;
    if (user.enroll && !this.reflector.getAllAndOverride<boolean>(ENROLL_KEY, targets)) {
      throw new ForbiddenException({ statusCode: 403, code: 'MFA_SETUP_REQUIRED', message: 'Add an authenticator app to continue.' });
    }
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    if (roles && !roles.includes(user.role) && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Role not allowed');
    }
    return true;
  }
}
