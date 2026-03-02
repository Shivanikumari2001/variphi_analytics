import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';

export const errorMappings: Record<
  string,
  { status: number; message: string }
> = {
  P2000: { status: HttpStatus.BAD_REQUEST, message: 'Input Data is too long' },
  P2001: { status: HttpStatus.NO_CONTENT, message: 'Record does not exist' },
  P2002: {
    status: HttpStatus.CONFLICT,
    message: 'Reference Data already exists',
  },
  P2025: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Invalid parameter provided',
  },
  P2026: { status: HttpStatus.NOT_FOUND, message: 'Resource not found' },
  P2027: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Unexpected error occurred',
  },
  P3000: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Prisma encountered an internal error',
  },
  P3001: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Invalid input for operation',
  },
  P3002: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Unauthorized access to resource',
  },
  P3003: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Prisma: Unique constraint violated',
  },
  P3004: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Prisma: Foreign key constraint failed',
  },
  P4000: { status: HttpStatus.BAD_REQUEST, message: 'Invalid request format' },
  P4001: {
    status: HttpStatus.FORBIDDEN,
    message: 'Access to the resource is forbidden',
  },
  P4002: {
    status: HttpStatus.NOT_ACCEPTABLE,
    message: 'Requested format not acceptable',
  },
  P4003: { status: HttpStatus.REQUEST_TIMEOUT, message: 'Request timed out' },
  P5000: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Internal server error',
  },
  P5001: { status: HttpStatus.BAD_GATEWAY, message: 'Bad gateway error' },
  P5002: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Service unavailable',
  },
  P5003: { status: HttpStatus.GATEWAY_TIMEOUT, message: 'Gateway timeout' },
  P5004: {
    status: HttpStatus.HTTP_VERSION_NOT_SUPPORTED,
    message: 'HTTP version not supported',
  },
  P5011: { status: HttpStatus.NOT_IMPLEMENTED, message: 'Not implemented' },
  P5012: { status: HttpStatus.BAD_GATEWAY, message: 'Bad gateway' },
  P5013: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Service unavailable',
  },
  P5014: { status: HttpStatus.GATEWAY_TIMEOUT, message: 'Gateway timeout' },
  P5015: {
    status: HttpStatus.HTTP_VERSION_NOT_SUPPORTED,
    message: 'HTTP version not supported',
  },
  // P5005: { status: HttpStatus.VARIANT_ALSO_NEGOTIATES, message: 'Variant also negotiates' },
  // P5006: { status: HttpStatus.INSUFFICIENT_STORAGE, message: 'Insufficient storage' },
  // P5007: { status: HttpStatus.LOOP_DETECTED, message: 'Loop detected' },
  // P5008: { status: HttpStatus.NETWORK_AUTHENTICATION_REQUIRED, message: 'Network authentication required' },
  // P5009: { status: HttpStatus.NETWORK_CONNECT_TIMEOUT_ERROR, message: 'Network connect timeout error' },
  // P5010: { status: HttpStatus.NETWORK_READ_TIMEOUT_ERROR, message: 'Network read timeout error' },
  // P5016: { status: HttpStatus.VARIANT_ALSO_NEGOTIATES, message: 'Variant also negotiates' },
  // P5017: { status: HttpStatus.INSUFFICIENT_STORAGE, message: 'Insufficient storage' },
  // P5018: { status: HttpStatus.LOOP_DETECTED, message: 'Loop detected' },
  // P5019: { status: HttpStatus.NETWORK_AUTHENTICATION_REQUIRED, message: 'Network authentication required' },
};

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaClientExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response: any = ctx.getResponse<Response>();
    // const request: any = ctx.getRequest<Request>();
    const errorMapping = errorMappings[exception.code];

    if (errorMapping) {
      const { status, message } = errorMapping;
      response.status(status).json({
        success: false,
        error:true,
        message: message
      });
    } else {  
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: true,
        message: 'Internal server error',
      });
    }
  }
}
