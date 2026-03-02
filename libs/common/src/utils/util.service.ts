import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenPayload } from '../interfaces';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class UtilService {
  @Inject(ConfigService) private readonly configService: ConfigService;
  @Inject(JwtService) private readonly jwtService: JwtService;

  public async setupToken(data, response) {
   
      const tokenPayload: TokenPayload = { userId: data.id };
      const expires = new Date();
      expires.setSeconds(
        expires.getSeconds() + this.configService.get('JWT.EXPIRE_TIME'),
      );
      const token = await this.jwtService.sign(tokenPayload);
      // response.cookie('Authentication', token, {
      //   httpOnly: true,
      //   expires,
      // });
      return token;
    
  }
}
