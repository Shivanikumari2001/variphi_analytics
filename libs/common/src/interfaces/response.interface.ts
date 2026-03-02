export interface ApiResponse {
    data: any[] | {}; // Or specify a more concrete type if known
    pagination?: {
      page: number;
      pageSize: number;
      totalCount: number;
    };
    // error: {
    //   code: string | number;
    //   message: string;
    // } | boolean;
    error: boolean;
    success: boolean;
  }