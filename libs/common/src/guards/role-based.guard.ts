import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles } from '../decorators';

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  matchRoles(roles: string[], userRoles: string[]) { 
    const data = roles.some((role) => userRoles.includes(role));
    return data
  }

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndMerge(Roles, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!roles) {
      return false;
    }

    const {response: user} = context.switchToHttp().getRequest().user;
    if (!user) {
      return false;
    }
   
    const isAuthorized = this.matchRoles(roles, user.roles);
    return isAuthorized;
  }
}
