import {
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Injectable,
  Inject,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { plainToClass } from 'class-transformer';
import { ApiResponse, TokenPayload } from '../interfaces';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthResponseDto } from '../dtos';
import { Status } from '@prisma/client';

interface ClassConstructor<T> {
  new (...args: any[]): T;
}

// export function SerializeAuthResponse<T>(): ReturnType<typeof UseInterceptors> {
//   return UseInterceptors(new SerializeAuthInterceptor());
// }

@Injectable()
export class AuthInterceptor<T> implements NestInterceptor<T, ApiResponse> {
  constructor(
    @Inject(ConfigService) private readonly configService: ConfigService,
    @Inject(JwtService) private readonly jwtService: JwtService,
  ) {}

  intercept(
    context: ExecutionContext,
    handler: CallHandler<T>,
  ): Observable<ApiResponse> {
    return handler
      .handle()
      .pipe(
        switchMap(async (data: any) =>
          this.serializeResponse(data.response, context),
        ),
      );
  }

  private async serializeResponse(
    data: any,
    context: ExecutionContext,
  ): Promise<ApiResponse> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
   
    if (request.path.includes('signin') &&  data.status !== Status.ACTIVE) {
      throw new UnauthorizedException(
        'Your are already registered. Wait we are approving you as admin or contact with us.',
      );
    }

    const jwt = this.extractJwtToken(request);
    if (request.path.includes('signout') && jwt) {
      await response.cookie('Authentication', jwt, {
        httpOnly: true,
        expires: new Date(0),
      });
      return data;
    }

   
    const token = await this.setupToken(data, response);
    //console.log("token====>", token)

    const res = plainToClass(
      AuthResponseDto,
      { ...data, token },
      {
        excludeExtraneousValues: true,
      },
    );

    return this.buildAuthResponse(res);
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

  private buildAuthResponse(data: any): ApiResponse {
    return {
      data: data,
      error: false,
      success: true,
    };
  }

  private async setupToken(data, response) {
    const tokenPayload: TokenPayload = { userId: data.id };
    const expires = new Date();

    expires.setSeconds(
      expires.getSeconds() + this.configService.get('JWT.EXPIRE_TIME'),
    );
    const token = await this.jwtService.sign(tokenPayload);
    response.cookie('Authentication', token, {
      httpOnly: true,
      expires,
    });
    return token;
  }
}
