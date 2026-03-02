import {
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Injectable,
  Inject,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { ApiResponse } from '../interfaces';


@Injectable()
export class LogoutInterceptor<T> implements NestInterceptor<T, ApiResponse> {
  constructor() {}

  intercept(
    context: ExecutionContext,
    handler: CallHandler<T>,
  ): Observable<ApiResponse> {
    return handler
      .handle()
      .pipe(
        switchMap(async (data: any) => this.serializeResponse(data, context)),
      );
  }

  private async serializeResponse(
    data: any,
    context: ExecutionContext,
  ): Promise<ApiResponse> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();

   
    const jwt = this.extractJwtToken(request);

    await response.cookie('Authentication', jwt, {
      httpOnly: true,
      expires: new Date(0),
    });

    return this.buildResponse(data);
  }

  private extractJwtToken(request: any): string | undefined {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.split(' ')[1];
    }
    const cookieHeader = request.headers.cookie;
    if (cookieHeader) {
      const jwtCookie = cookieHeader
        .split(';')
        .find((c: string) => c.trim().startsWith('Authentication='));
      if (jwtCookie) {
        return jwtCookie.split('=')[1];
      }
    }
    return undefined;
  }

  private buildResponse(data: any): ApiResponse {
    return {
      data: {
        msg: 'Logot successfully!',
      },
      error: false,
      success: true,
    };
  }
}
