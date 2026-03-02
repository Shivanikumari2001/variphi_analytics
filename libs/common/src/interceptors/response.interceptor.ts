import {
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Injectable,
  UseInterceptors,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { plainToClass } from 'class-transformer';
import { ApiResponse } from '../interfaces';

interface ClassConstructor<T> {
  new (...args: any[]): T;
}

// Decorator for applying the serialization interceptor
export function SerializeResponse<T>(
  dto: ClassConstructor<T>,
): ReturnType<typeof UseInterceptors> {
  return UseInterceptors(new SerializeInterceptor(dto));
}

@Injectable()
export class SerializeInterceptor<T>
  implements NestInterceptor<T, ApiResponse>
{
  constructor(private readonly dto: ClassConstructor<T>) {}

  // Intercepting HTTP request/response
  intercept(
    context: ExecutionContext,
    handler: CallHandler<T>,
  ): Observable<ApiResponse> {
    return handler.handle().pipe(
      map((data: any) => {
        // Handle file download internally and return nothing for file downloads
        if (data?.buffer_data) {
          // console.log('data::buffer====>', data?.buffer_data);
          this.handleFileDownload(data, context);
          return null; // Since the response is handled directly, return null for file download cases
        }

        // Otherwise, return standard API response
        return this.handleApiResponse(data, context);
      }),
    );
  }

  // Handle file download response
  private handleFileDownload(data: any, context: ExecutionContext): void {
    if (!data.name || !data.buffer_data) {
      throw new Error('Invalid data for download.');
    }
    const response = context.switchToHttp().getResponse();
    // Set the headers for the file download
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename=dataset-${data.name}.zip`,
    );
    // Set content length for better handling in the browser
    response.setHeader('Content-Length', Buffer.byteLength(data.buffer_data));
    // Send buffer data directly as response (no return needed)
    response.send(data.buffer_data);
  }

  // Handle API JSON response
  private handleApiResponse(data: any, context: ExecutionContext): ApiResponse {
    const request = context.switchToHttp().getRequest();
    const { response: resData, totalCount } = data;

    // Validate and transform the response data
    const validatedResponse = plainToClass(this.dto, resData, {
      excludeExtraneousValues: true,
    });

    // Handle paginated response if necessary
    if (Array.isArray(validatedResponse)) {
      return this.buildPaginatedResponse(
        validatedResponse,
        totalCount,
        request.query,
      );
    }

    // Return standard API response
    return { data: validatedResponse, error: false, success: true };
  }

  // Build paginated response
  private buildPaginatedResponse(
    data: any[],
    totalCount: number,
    query: { [key: string]: any },
  ): ApiResponse {
    const page = Number(query.page) || 1;
    const pageSize = Number(query.limit) || Number(query.pageSize) || 10;

    return {
      data,
      pagination: {
        page,
        pageSize,
        totalCount,
      },
      error: false,
      success: true,
    };
  }
}
